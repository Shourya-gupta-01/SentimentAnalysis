/* ============================================================
   SEMANTIC ANALYSIS — Frontend JavaScript
   Handles tab switching, API calls, file uploads, and Chart.js
   dashboard rendering.
   ============================================================ */

const API_BASE_URL = "http://127.0.0.1:8000";

// ---- DOM Elements ----
const tabs = document.querySelectorAll(".tab-btn");
const tabContents = document.querySelectorAll(".tab-content");

// Text analysis
const textInput = document.getElementById("textInput");
const analyzeBtn = document.getElementById("analyzeBtn");
const output = document.getElementById("output");

// PDF
const pdfDropZone = document.getElementById("pdfDropZone");
const pdfFileInput = document.getElementById("pdfFileInput");
const pdfFileInfo = document.getElementById("pdfFileInfo");
const analyzePdfBtn = document.getElementById("analyzePdfBtn");

// CSV
const csvDropZone = document.getElementById("csvDropZone");
const csvFileInput = document.getElementById("csvFileInput");
const csvFileInfo = document.getElementById("csvFileInfo");
const analyzeCsvBtn = document.getElementById("analyzeCsvBtn");

// Dashboard
const dashboard = document.getElementById("dashboard");
const summaryCards = document.getElementById("summaryCards");
const insightsRow = document.getElementById("insightsRow");
const topicInsightsRow = document.getElementById("topicInsightsRow");
const reviewsTableBody = document.getElementById("reviewsTableBody");
const loader = document.getElementById("loader");

// Chart instances (destroy before re-creating)
let pieChartInstance = null;
let barChartInstance = null;
let topicChartInstance = null;

// Selected files
let selectedPdfFile = null;
let selectedCsvFile = null;


// ============================================================
// TAB SWITCHING
// ============================================================
tabs.forEach(tab => {
    tab.addEventListener("click", () => {
        // Remove active from all
        tabs.forEach(t => t.classList.remove("active"));
        tabContents.forEach(c => c.classList.remove("active"));

        // Activate clicked tab
        tab.classList.add("active");
        const target = tab.getAttribute("data-tab");
        document.getElementById(`content-${target}`).classList.add("active");
    });
});


// ============================================================
// 1) TEXT ANALYSIS (Single Query)
// ============================================================
analyzeBtn.addEventListener("click", async () => {
    const text = textInput.value.trim();

    if (text === "") {
        output.innerHTML = `<div class="error-message">Please enter some text to analyze!</div>`;
        return;
    }

    // Show loading in output
    output.innerHTML = `<div class="loader-container" style="display:flex;padding:20px;">
        <div class="loader-spinner"></div>
        <p class="loader-text">Analyzing...</p>
    </div>`;

    try {
        const response = await fetch(`${API_BASE_URL}/analyze`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text }),
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || "Analysis failed");
        }

        const data = await response.json();
        renderSingleResult(data);
    } catch (error) {
        output.innerHTML = `<div class="error-message">Error: ${error.message}</div>`;
    }
});

// Enter key support
textInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") analyzeBtn.click();
});

function renderSingleResult(data) {
    const { label, probability } = data;

    const probBars = Object.entries(probability)
        .map(([key, value]) => {
            const pct = (value * 100).toFixed(1);
            return `
                <div class="prob-row">
                    <span class="prob-label">${key}</span>
                    <div class="prob-bar-bg">
                        <div class="prob-bar-fill ${key}" style="width: ${pct}%"></div>
                    </div>
                    <span class="prob-value">${pct}%</span>
                </div>
            `;
        })
        .join("");

    output.innerHTML = `
        <div class="result-card">
            <div class="result-label ${label}">${label}</div>
            <div class="probability-bars">
                ${probBars}
            </div>
        </div>
    `;
}


// ============================================================
// 2) PDF UPLOAD
// ============================================================
setupUploadZone(pdfDropZone, pdfFileInput, pdfFileInfo, ".pdf", (file) => {
    selectedPdfFile = file;
    analyzePdfBtn.disabled = false;
});

analyzePdfBtn.addEventListener("click", async () => {
    if (!selectedPdfFile) return;
    await analyzeFile(selectedPdfFile, "pdf");
});


// ============================================================
// 3) CSV UPLOAD
// ============================================================
setupUploadZone(csvDropZone, csvFileInput, csvFileInfo, ".csv", (file) => {
    selectedCsvFile = file;
    analyzeCsvBtn.disabled = false;
});

analyzeCsvBtn.addEventListener("click", async () => {
    if (!selectedCsvFile) return;
    await analyzeFile(selectedCsvFile, "csv");
});


// ============================================================
// FILE UPLOAD HELPERS
// ============================================================
function setupUploadZone(dropZone, fileInput, fileInfo, accept, onSelect) {
    // Click to browse
    dropZone.addEventListener("click", () => fileInput.click());

    // File selected via browse
    fileInput.addEventListener("change", () => {
        if (fileInput.files.length > 0) {
            const file = fileInput.files[0];
            onSelect(file);
            fileInfo.textContent = `📄 ${file.name} (${formatFileSize(file.size)})`;
        }
    });

    // Drag events
    dropZone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropZone.classList.add("drag-over");
    });

    dropZone.addEventListener("dragleave", () => {
        dropZone.classList.remove("drag-over");
    });

    dropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropZone.classList.remove("drag-over");

        const file = e.dataTransfer.files[0];
        if (file && file.name.toLowerCase().endsWith(accept)) {
            onSelect(file);
            fileInfo.textContent = `📄 ${file.name} (${formatFileSize(file.size)})`;
        } else {
            fileInfo.textContent = `❌ Invalid file type. Please upload a ${accept.toUpperCase()} file.`;
        }
    });
}

function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}


// ============================================================
// ANALYZE FILE (common for PDF & CSV)
// ============================================================
async function analyzeFile(file, type) {
    // Show loader, hide dashboard
    loader.style.display = "flex";
    dashboard.style.display = "none";

    const formData = new FormData();
    formData.append("file", file);

    const endpoint = type === "pdf" ? "/analyze/pdf" : "/analyze/csv";

    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            method: "POST",
            body: formData,
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || "Analysis failed");
        }

        const data = await response.json();
        loader.style.display = "none";
        renderDashboard(data);
    } catch (error) {
        loader.style.display = "none";
        dashboard.style.display = "none";
        alert(`Error: ${error.message}`);
    }
}


// ============================================================
// DASHBOARD RENDERING
// ============================================================
function renderDashboard(data) {
    dashboard.style.display = "block";

    renderSummaryCards(data);
    renderInsights(data);
    renderSentimentPieChart(data);
    renderLabelBarChart(data);
    renderTopicSentimentChart(data);
    renderTopicInsights(data);
    renderReviewsTable(data);

    // Scroll to dashboard
    dashboard.scrollIntoView({ behavior: "smooth", block: "start" });
}


// --- Summary Cards ---
function renderSummaryCards(data) {
    const { summary, label_analysis } = data;
    const order = ["positive", "negative", "neutral"];
    const icons = { positive: "👍", negative: "👎", neutral: "😐" };

    summaryCards.innerHTML = order.map(label => {
        const count = summary[label] || 0;
        const pct = label_analysis[label]?.percentage || 0;
        return `
            <div class="summary-card ${label}">
                <div class="count">${count}</div>
                <div class="label-text">${icons[label]} ${label}</div>
                <div class="percentage">${pct}%</div>
            </div>
        `;
    }).join("");
}


// --- Insights (Best / Worst) ---
function renderInsights(data) {
    const { label_analysis } = data;
    const entries = Object.entries(label_analysis).sort((a, b) => b[1].count - a[1].count);

    const best = entries[0];
    const worst = entries[entries.length - 1];

    insightsRow.innerHTML = `
        <div class="insight-card">
            <div class="insight-icon best">🏆</div>
            <div class="insight-info">
                <h4>Best Sentiment</h4>
                <p class="best-label">${best[0]}</p>
                <p class="insight-stat">${best[1].count} reviews (${best[1].percentage}%)</p>
            </div>
        </div>
        <div class="insight-card">
            <div class="insight-icon worst">⚠️</div>
            <div class="insight-info">
                <h4>Least Sentiment</h4>
                <p class="worst-label">${worst[0]}</p>
                <p class="insight-stat">${worst[1].count} reviews (${worst[1].percentage}%)</p>
            </div>
        </div>
    `;
}


// --- Pie / Doughnut Chart ---
function renderSentimentPieChart(data) {
    const ctx = document.getElementById("sentimentPieChart").getContext("2d");

    // Destroy previous instance
    if (pieChartInstance) pieChartInstance.destroy();

    const { summary } = data;

    pieChartInstance = new Chart(ctx, {
        type: "doughnut",
        data: {
            labels: ["Positive", "Negative", "Neutral"],
            datasets: [{
                data: [summary.positive || 0, summary.negative || 0, summary.neutral || 0],
                backgroundColor: [
                    "rgba(74, 222, 128, 0.8)",
                    "rgba(248, 113, 113, 0.8)",
                    "rgba(253, 224, 71, 0.8)",
                ],
                borderColor: [
                    "rgba(74, 222, 128, 1)",
                    "rgba(248, 113, 113, 1)",
                    "rgba(253, 224, 71, 1)",
                ],
                borderWidth: 2,
                hoverOffset: 8,
            }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            cutout: "55%",
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        color: "rgba(255, 255, 255, 0.8)",
                        padding: 16,
                        font: { size: 13 },
                    },
                },
                tooltip: {
                    backgroundColor: "rgba(15, 23, 42, 0.9)",
                    titleColor: "#fff",
                    bodyColor: "#fff",
                    borderColor: "rgba(255,255,255,0.1)",
                    borderWidth: 1,
                    padding: 12,
                    callbacks: {
                        label: (ctx) => {
                            const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                            const pct = total > 0 ? ((ctx.raw / total) * 100).toFixed(1) : 0;
                            return ` ${ctx.label}: ${ctx.raw} (${pct}%)`;
                        }
                    }
                },
            },
        },
    });
}


// --- Bar Chart (Label Analysis) ---
function renderLabelBarChart(data) {
    const ctx = document.getElementById("labelBarChart").getContext("2d");

    // Destroy previous instance
    if (barChartInstance) barChartInstance.destroy();

    const { label_analysis } = data;
    const labels = Object.keys(label_analysis).map(l => l.charAt(0).toUpperCase() + l.slice(1));
    const counts = Object.values(label_analysis).map(la => la.count);
    const percentages = Object.values(label_analysis).map(la => la.percentage);

    const bgColors = labels.map(l => {
        const lower = l.toLowerCase();
        if (lower === "positive") return "rgba(74, 222, 128, 0.7)";
        if (lower === "negative") return "rgba(248, 113, 113, 0.7)";
        return "rgba(253, 224, 71, 0.7)";
    });

    const borderColors = labels.map(l => {
        const lower = l.toLowerCase();
        if (lower === "positive") return "rgba(74, 222, 128, 1)";
        if (lower === "negative") return "rgba(248, 113, 113, 1)";
        return "rgba(253, 224, 71, 1)";
    });

    barChartInstance = new Chart(ctx, {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Review Count",
                data: counts,
                backgroundColor: bgColors,
                borderColor: borderColors,
                borderWidth: 2,
                borderRadius: 8,
                barPercentage: 0.6,
            }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            indexAxis: "y",
            scales: {
                x: {
                    beginAtZero: true,
                    ticks: {
                        color: "rgba(255,255,255,0.6)",
                        stepSize: 1,
                    },
                    grid: {
                        color: "rgba(255,255,255,0.06)",
                    },
                },
                y: {
                    ticks: {
                        color: "rgba(255,255,255,0.8)",
                        font: { size: 13, weight: "bold" },
                    },
                    grid: {
                        display: false,
                    },
                },
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: "rgba(15, 23, 42, 0.9)",
                    titleColor: "#fff",
                    bodyColor: "#fff",
                    borderColor: "rgba(255,255,255,0.1)",
                    borderWidth: 1,
                    padding: 12,
                    callbacks: {
                        label: (ctx) => {
                            const idx = ctx.dataIndex;
                            return ` Count: ${counts[idx]} (${percentages[idx]}%)`;
                        }
                    }
                },
            },
        },
    });
}


// --- Reviews Table ---
function renderReviewsTable(data) {
    const { reviews } = data;

    reviewsTableBody.innerHTML = reviews.map((review, i) => {
        const maxProb = Math.max(...Object.values(review.probability));
        const confidence = (maxProb * 100).toFixed(1);

        // Truncate long reviews for display
        const displayText = review.text.length > 80
            ? review.text.substring(0, 80) + "..."
            : review.text;

        // Topic badges
        const topics = review.topics || [];
        const topicBadges = topics.length > 0
            ? topics.map(t => `<span class="topic-badge">${formatTopicName(t)}</span>`).join("")
            : '<span style="opacity:0.4;font-size:0.8rem;">—</span>';

        return `
            <tr>
                <td>${i + 1}</td>
                <td class="review-text" title="${escapeHtml(review.text)}">${escapeHtml(displayText)}</td>
                <td><div class="topics-cell">${topicBadges}</div></td>
                <td><span class="sentiment-badge ${review.label}">${review.label}</span></td>
                <td>${confidence}%</td>
            </tr>
        `;
    }).join("");
}


// --- Topic Sentiment Stacked Bar Chart ---
function renderTopicSentimentChart(data) {
    const ctx = document.getElementById("topicSentimentChart").getContext("2d");
    const panel = document.getElementById("topicChartPanel");

    if (topicChartInstance) topicChartInstance.destroy();

    const { topic_sentiment_analysis } = data;

    if (!topic_sentiment_analysis || Object.keys(topic_sentiment_analysis).length === 0) {
        panel.style.display = "none";
        return;
    }

    panel.style.display = "block";

    // Sort by total reviews descending, take top 12
    const sorted = Object.entries(topic_sentiment_analysis)
        .sort((a, b) => b[1].total - a[1].total)
        .slice(0, 12);

    const labels = sorted.map(([t]) => formatTopicName(t));
    const posData = sorted.map(([, v]) => v.positive);
    const negData = sorted.map(([, v]) => v.negative);
    const neuData = sorted.map(([, v]) => v.neutral);

    topicChartInstance = new Chart(ctx, {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Positive",
                    data: posData,
                    backgroundColor: "rgba(74, 222, 128, 0.75)",
                    borderColor: "rgba(74, 222, 128, 1)",
                    borderWidth: 1,
                    borderRadius: 4,
                },
                {
                    label: "Negative",
                    data: negData,
                    backgroundColor: "rgba(248, 113, 113, 0.75)",
                    borderColor: "rgba(248, 113, 113, 1)",
                    borderWidth: 1,
                    borderRadius: 4,
                },
                {
                    label: "Neutral",
                    data: neuData,
                    backgroundColor: "rgba(253, 224, 71, 0.75)",
                    borderColor: "rgba(253, 224, 71, 1)",
                    borderWidth: 1,
                    borderRadius: 4,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    stacked: true,
                    ticks: {
                        color: "rgba(255,255,255,0.7)",
                        font: { size: 11 },
                        maxRotation: 45,
                    },
                    grid: { display: false },
                },
                y: {
                    stacked: true,
                    beginAtZero: true,
                    ticks: {
                        color: "rgba(255,255,255,0.6)",
                        stepSize: 1,
                    },
                    grid: { color: "rgba(255,255,255,0.06)" },
                },
            },
            plugins: {
                legend: {
                    position: "top",
                    labels: {
                        color: "rgba(255,255,255,0.8)",
                        padding: 16,
                        font: { size: 12 },
                        usePointStyle: true,
                        pointStyleWidth: 12,
                    },
                },
                tooltip: {
                    backgroundColor: "rgba(15, 23, 42, 0.9)",
                    titleColor: "#fff",
                    bodyColor: "#fff",
                    borderColor: "rgba(255,255,255,0.1)",
                    borderWidth: 1,
                    padding: 12,
                },
            },
        },
    });
}


// --- Topic Insights (Best / Worst Topic) ---
function renderTopicInsights(data) {
    const { best_topic, worst_topic } = data;

    if (!best_topic && !worst_topic) {
        topicInsightsRow.innerHTML = "";
        return;
    }

    topicInsightsRow.innerHTML = `
        ${best_topic ? `
        <div class="insight-card">
            <div class="insight-icon best">🌟</div>
            <div class="insight-info">
                <h4>Best Topic (Highest Positive %)</h4>
                <p class="best-label">${formatTopicName(best_topic.name)}</p>
                <p class="insight-stat">${best_topic.positive_ratio}% positive · ${best_topic.total} reviews</p>
            </div>
        </div>` : ''}
        ${worst_topic ? `
        <div class="insight-card">
            <div class="insight-icon worst">📉</div>
            <div class="insight-info">
                <h4>Worst Topic (Lowest Positive %)</h4>
                <p class="worst-label">${formatTopicName(worst_topic.name)}</p>
                <p class="insight-stat">${worst_topic.positive_ratio}% positive · ${worst_topic.total} reviews</p>
            </div>
        </div>` : ''}
    `;
}


// ============================================================
// UTILITY
// ============================================================
function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

function formatTopicName(name) {
    return name.replace(/_/g, " ").replace(/&/g, "&");
}
