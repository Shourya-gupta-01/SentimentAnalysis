import io
import fitz  # PyMuPDF
import pandas as pd


def extract_reviews_from_pdf(file_bytes: bytes) -> list[str]:
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    reviews = []

    for page in doc:
        text = page.get_text("text")
        lines = text.split("\n")
        for line in lines:
            stripped = line.strip()
            if stripped:
                reviews.append(stripped)

    doc.close()
    return reviews


def extract_reviews_from_csv(file_bytes: bytes) -> list[str]:
    df = pd.read_csv(io.BytesIO(file_bytes))

    if df.empty:
        return []

    target_names = ["review", "text", "comment", "feedback", "message", "content", "description"]

    text_column = None

    for col in df.columns:
        if col.strip().lower() in target_names:
            text_column = col
            break

    if text_column is None:
        for col in df.columns:
            if df[col].dtype == "object":
                text_column = col
                break

    if text_column is None:
        text_column = df.columns[0]

    reviews = df[text_column].dropna().astype(str).tolist()
    reviews = [r.strip() for r in reviews if r.strip()]

    return reviews


def analyze_reviews(sentiment_model, topic_model, reviews: list[str]) -> dict:
    results = []
    summary = {"positive": 0, "negative": 0, "neutral": 0}

    topic_sentiments: dict[str, dict[str, int]] = {}

    for review_text in reviews:
        # Sentiment analysis
        sent_prediction = sentiment_model.sentiment(review_text, return_probability=True)
        sent_label = sent_prediction["label"]
        sent_probability = sent_prediction["probability"]

        # Topic classification
        topic_prediction = topic_model.topic(review_text, return_probability=True)
        topic_labels = topic_prediction["label"]  # list of topic strings
        topic_probability = topic_prediction.get("probability", {})

        results.append({
            "text": review_text,
            "label": sent_label,
            "probability": sent_probability,
            "topics": topic_labels,
            "topic_probability": topic_probability,
        })

        if sent_label in summary:
            summary[sent_label] += 1

        for topic in topic_labels:
            if topic not in topic_sentiments:
                topic_sentiments[topic] = {"positive": 0, "negative": 0, "neutral": 0}
            topic_sentiments[topic][sent_label] += 1

    total = len(reviews)

    label_analysis = {}
    for sentiment_label, count in summary.items():
        label_analysis[sentiment_label] = {
            "count": count,
            "percentage": round((count / total) * 100, 2) if total > 0 else 0,
        }

    # Topic-sentiment analysis: for each topic, show sentiment breakdown
    topic_sentiment_analysis = {}
    for topic, sentiments in topic_sentiments.items():
        topic_total = sum(sentiments.values())
        positive_ratio = sentiments["positive"] / topic_total if topic_total > 0 else 0
        topic_sentiment_analysis[topic] = {
            "total": topic_total,
            "positive": sentiments["positive"],
            "negative": sentiments["negative"],
            "neutral": sentiments["neutral"],
            "positive_ratio": round(positive_ratio * 100, 2),
        }

    # Sort topics by positive_ratio to identify best/worst
    sorted_topics = sorted(
        topic_sentiment_analysis.items(),
        key=lambda x: x[1]["positive_ratio"],
        reverse=True,
    )

    best_topic = sorted_topics[0] if sorted_topics else None
    worst_topic = sorted_topics[-1] if sorted_topics else None

    return {
        "total_reviews": total,
        "summary": summary,
        "reviews": results,
        "label_analysis": label_analysis,
        "topic_sentiment_analysis": topic_sentiment_analysis,
        "best_topic": {"name": best_topic[0], **best_topic[1]} if best_topic else None,
        "worst_topic": {"name": worst_topic[0], **worst_topic[1]} if worst_topic else None,
    }
