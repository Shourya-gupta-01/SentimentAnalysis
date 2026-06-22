from contextlib import asynccontextmanager
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import tweetnlp
import tweetnlp.util
import urllib.request

from utils import (
    extract_reviews_from_pdf,
    extract_reviews_from_csv,
    analyze_reviews,
)
import transformers

original_config_fp = transformers.AutoConfig.from_pretrained
original_tokenizer_fp = transformers.AutoTokenizer.from_pretrained
original_model_fp = transformers.AutoModelForSequenceClassification.from_pretrained
original_token_fp = transformers.AutoModelForTokenClassification.from_pretrained

def _patched_config_fp(pretrained_model_name_or_path, *model_args, **kwargs):
    kwargs.pop("use_auth_token", None)
    return original_config_fp(pretrained_model_name_or_path, *model_args, **kwargs)

def _patched_tokenizer_fp(pretrained_model_name_or_path, *model_args, **kwargs):
    kwargs.pop("use_auth_token", None)
    return original_tokenizer_fp(pretrained_model_name_or_path, *model_args, **kwargs)

def _patched_model_fp(pretrained_model_name_or_path, *model_args, **kwargs):
    kwargs.pop("use_auth_token", None)
    return original_model_fp(pretrained_model_name_or_path, *model_args, **kwargs)

def _patched_token_fp(pretrained_model_name_or_path, *model_args, **kwargs):
    kwargs.pop("use_auth_token", None)
    return original_token_fp(pretrained_model_name_or_path, *model_args, **kwargs)

transformers.AutoConfig.from_pretrained = _patched_config_fp
transformers.AutoTokenizer.from_pretrained = _patched_tokenizer_fp
transformers.AutoModelForSequenceClassification.from_pretrained = _patched_model_fp
transformers.AutoModelForTokenClassification.from_pretrained = _patched_token_fp

# Also restore batch_encode_plus which tweetnlp uses but was removed in v5
def _patched_batch_encode_plus(self, *args, **kwargs):
    return self.__call__(*args, **kwargs)
transformers.PreTrainedTokenizerBase.batch_encode_plus = _patched_batch_encode_plus

sentiment_model = None
topic_model = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load the tweetnlp sentiment and topic models once on startup."""
    global sentiment_model, topic_model
    print("Loading tweetnlp sentiment model...")
    sentiment_model = tweetnlp.load_model("sentiment")
    print("Sentiment model loaded!")
    print("Loading tweetnlp topic classification model...")
    topic_model = tweetnlp.load_model("topic_classification")
    print("Topic model loaded!")
    print("All models ready!")
    yield
    print("Shutting down...")

app = FastAPI(
    title="Sentiment Analysis API",
    description="Analyze sentiment of text, PDF reviews, and CSV reviews using tweetnlp.",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS – allow frontend origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class TextRequest(BaseModel):
    text: str

class SingleSentimentResponse(BaseModel):
    text: str
    label: str
    probability: dict

@app.get("/")
async def root():
    """Health check endpoint."""
    return {"status": "ok", "message": "Sentiment Analysis API is running."}


@app.post("/analyze", response_model=SingleSentimentResponse)
async def analyze_text(request: TextRequest):
    """
    Analyze the sentiment of a single text query.
    Returns the label (positive / negative / neutral) and probabilities.
    """
    if not request.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty.")

    prediction = sentiment_model.sentiment(
        request.text.strip(), return_probability=True
    )

    return {
        "text": request.text.strip(),
        "label": prediction["label"],
        "probability": prediction["probability"],
    }


@app.post("/analyze/pdf")
async def analyze_pdf(file: UploadFile = File(...)):
    """
    Upload a PDF file containing reviews (one per non-empty line).
    Returns sentiment counts, per-review labels, and label analysis.
    """
    # Validate file type
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Invalid file type. Please upload a PDF file.",
        )

    try:
        contents = await file.read()
        reviews = extract_reviews_from_pdf(contents)
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Failed to parse PDF: {str(e)}",
        )

    if not reviews:
        raise HTTPException(
            status_code=400,
            detail="No reviews found in the PDF. The file appears to be empty.",
        )

    result = analyze_reviews(sentiment_model, topic_model, reviews)
    return result


@app.post("/analyze/csv")
async def analyze_csv(file: UploadFile = File(...)):
    """
    Upload a CSV file containing reviews.
    Auto-detects the text column (review, text, comment, feedback, etc.).
    Returns sentiment counts, per-review labels, and label analysis.
    """
    # Validate file type
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Invalid file type. Please upload a CSV file.",
        )

    try:
        contents = await file.read()
        reviews = extract_reviews_from_csv(contents)
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Failed to parse CSV: {str(e)}",
        )

    if not reviews:
        raise HTTPException(
            status_code=400,
            detail="No reviews found in the CSV. Check that the file has a text column.",
        )

    result = analyze_reviews(sentiment_model, topic_model, reviews)
    return result