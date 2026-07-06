document.addEventListener("DOMContentLoaded", () => {
  const appState = {
    currentLanguage: "en",
    currentImageFile: null,
    currentFaceFile: null,
    latestPrediction: null,
    charts: {
      probability: null,
      scanTrend: null,
      diseaseTrend: null,
    },
    tips: [],
    tipsIndex: 0,
    loadingTimer: null,
    loadingProgress: 0,
    webcamStream: null,
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  const elements = {
    navLinks: $("#navLinks"),
    hamburger: $("#hamburger"),
    darkToggle: $("#darkToggle"),
    voiceBtn: $("#voiceBtn"),
    langSelect: $("#langSelect"),
    fileInput: $("#fileInput"),
    faceInput: $("#faceInput"),
    uploadZone: $("#uploadZone"),
    faceUploadZone: $("#faceUploadZone"),
    previewContainer: $("#previewContainer"),
    previewImg: $("#previewImg"),
    removeImg: $("#removeImg"),
    analyzeBtn: $("#analyzeBtn"),
    analyzeBtnText: $("#analyzeBtnText"),
    startCamBtn: $("#startCamBtn"),
    captureBtn: $("#captureBtn"),
    webcamVideo: $("#webcamVideo"),
    webcamCanvas: $("#webcamCanvas"),
    webcamOverlay: $("#webcamOverlay"),
    loadingOverlay: $("#loadingOverlay"),
    loadingBar: $("#loadingBar"),
    loadingText: $("#loadingText"),
    step1: $("#step1"),
    step2: $("#step2"),
    step3: $("#step3"),
    resultSection: $("#resultSection"),
    diseaseBadge: $("#diseaseBadge"),
    riskBadge: $("#riskBadge"),
    diseaseTitle: $("#diseaseTitle"),
    diseaseDesc: $("#diseaseDesc"),
    causesList: $("#causesList"),
    symptomsList: $("#symptomsList"),
    recommendation: $("#recommendation"),
    consultBanner: $("#consultBanner"),
    confValue: $("#confValue"),
    confRing: $("#confRing"),
    probChart: $("#probChart"),
    reportDownloadBtn: $("#downloadReportBtn"),
    emailReportBtn: $("#emailReportBtn"),
    newScanBtn: $("#newScanBtn"),
    patientName: $("#patientName"),
    patientAge: $("#patientAge"),
    patientGender: $("#patientGender"),
    patientEmail: $("#patientEmail"),
    citySearch: $("#citySearch"),
    searchHospBtn: $("#searchHospBtn"),
    hospitalsGrid: $("#hospitalsGrid"),
    facePreview: $("#facePreview"),
    faceImg: $("#faceImg"),
    detectFaceBtn: $("#detectFaceBtn"),
    frameResult: $("#frameResult"),
    faceShapeBadge: $("#faceShapeBadge"),
    faceShapeTitle: $("#faceShapeTitle"),
    faceShapeDesc: $("#faceShapeDesc"),
    frameRecs: $("#frameRecs"),
    tipsCarousel: $("#tipsCarousel"),
    tipsPrev: $("#tipsPrev"),
    tipsNext: $("#tipsNext"),
    carouselDots: $("#carouselDots"),
    totalScans: $("#totalScans"),
    healthyEyes: $("#healthyEyes"),
    diseasesDetected: $("#diseasesDetected"),
    hospitalSearches: $("#hospitalSearches"),
    reportsDownloaded: $("#reportsDownloaded"),
    activityList: $("#activityList"),
    scanHistoryChart: $("#scanHistoryChart"),
    diseaseChart: $("#diseaseChart"),
    testimonialsGrid: $("#testimonialsGrid"),
    toast: $("#toast"),
  };

  const translations = {
    en: {
      heroBadge: "AI-Powered Healthcare",
      heroTitle: "Detect Eye Diseases<br><span class=\"gradient-text\">Instantly with AI</span>",
      heroSubtitle:
        "Upload your eye image or use your webcam. Our advanced AI detects Cataract, Glaucoma, Diabetic Retinopathy and more in seconds.",
      startScan: "Start Eye Scan",
      viewDashboard: "View Dashboard",
      scannerTitle: "Eye Disease Detection",
      scannerSub: "Upload an eye image or use your webcam for instant AI-powered diagnosis",
      hospitalTitle: "Eye Hospitals",
      hospitalSub: "Find the best eye care centers near you",
      tipsTitle: "Eye Care Tips",
      tipsSub: "Expert advice to keep your eyes healthy",
      dashboardTitle: "Your Dashboard",
      dashboardSub: "Track your eye health journey",
      analyzeEye: "Analyze Eye",
    },
    hi: {
      heroBadge: "एआई-संचालित स्वास्थ्य",
      heroTitle: "आंखों की बीमारियां पहचानें<br><span class=\"gradient-text\">AI के साथ तुरंत</span>",
      heroSubtitle:
        "अपनी आंखों की छवि अपलोड करें या वेबकैम का उपयोग करें। हमारा उन्नत AI कुछ ही सेकंड में Cataract, Glaucoma, Diabetic Retinopathy और अन्य का पता लगाता है।",
      startScan: "स्कैन शुरू करें",
      viewDashboard: "डैशबोर्ड देखें",
      scannerTitle: "आंखों की पहचान",
      scannerSub: "तुरंत AI-आधारित जांच के लिए आंखों की छवि अपलोड करें या वेबकैम उपयोग करें",
      hospitalTitle: "आंखों के अस्पताल",
      hospitalSub: "अपने पास के बेहतरीन नेत्र चिकित्सा केंद्र खोजें",
      tipsTitle: "आंखों की देखभाल के टिप्स",
      tipsSub: "अपनी आंखों को स्वस्थ रखने के लिए विशेषज्ञ सलाह",
      dashboardTitle: "आपका डैशबोर्ड",
      dashboardSub: "अपनी आंखों की सेहत की यात्रा पर नज़र रखें",
      analyzeEye: "आंख विश्लेषण करें",
    },
    ta: {
      heroBadge: "AI இயக்கப்படும் சுகாதாரம்",
      heroTitle: "கண் நோய்களை கண்டறியுங்கள்<br><span class=\"gradient-text\">AI உடன் உடனடியாக</span>",
      heroSubtitle:
        "உங்கள் கண் படத்தை பதிவேற்றவும் அல்லது வெப்கேம் பயன்படுத்தவும். எங்கள் AI சில விநாடிகளில் Cataract, Glaucoma, Diabetic Retinopathy மற்றும் பலவற்றைக் கண்டறிகிறது.",
      startScan: "ஸ்கேன் தொடங்கு",
      viewDashboard: "டாஷ்போர்டைக் காண்க",
      scannerTitle: "கண் நோய் கண்டறிதல்",
      scannerSub: "உடனடி AI அடிப்படையிலான கண்டறிதலுக்காக கண் படத்தை பதிவேற்றவும் அல்லது வெப்கேம் பயன்படுத்தவும்",
      hospitalTitle: "கண் மருத்துவமனைகள்",
      hospitalSub: "உங்களுக்கு அருகிலுள்ள சிறந்த கண் பராமரிப்பு மையங்களை கண்டறியுங்கள்",
      tipsTitle: "கண் பராமரிப்பு குறிப்புகள்",
      tipsSub: "உங்கள் கண்களை ஆரோக்கியமாக வைத்திருக்க நிபுணர் ஆலோசனைகள்",
      dashboardTitle: "உங்கள் டாஷ்போர்டு",
      dashboardSub: "உங்கள் கண் ஆரோக்கிய பயணத்தை கண்காணிக்கவும்",
      analyzeEye: "கண் பகுப்பாய்வு",
    },
  };

  function scrollToSection(selector) {
    const target = document.querySelector(selector);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  window.scrollToSection = scrollToSection;

  function showToast(message) {
    if (!elements.toast) return;
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => elements.toast.classList.remove("show"), 2800);
  }

  function setLoading(show, label = "Analyzing your image...") {
    if (!elements.loadingOverlay) return;
    if (show) {
      elements.loadingOverlay.style.display = "grid";
      elements.loadingText.textContent = label;
      elements.loadingBar.style.width = "8%";
      elements.step1.classList.add("active");
      elements.step2.classList.remove("active");
      elements.step3.classList.remove("active");
      appState.loadingProgress = 8;
      clearInterval(appState.loadingTimer);
      appState.loadingTimer = setInterval(() => {
        appState.loadingProgress = Math.min(appState.loadingProgress + 9, 88);
        elements.loadingBar.style.width = `${appState.loadingProgress}%`;
        if (appState.loadingProgress > 28) elements.step2.classList.add("active");
        if (appState.loadingProgress > 62) elements.step3.classList.add("active");
      }, 220);
      return;
    }

    clearInterval(appState.loadingTimer);
    elements.loadingBar.style.width = "100%";
    setTimeout(() => {
      elements.loadingOverlay.style.display = "none";
      elements.loadingBar.style.width = "0%";
    }, 180);
  }

  function setLanguage(language) {
    appState.currentLanguage = language;
    const strings = translations[language] || translations.en;
    document.documentElement.lang = language;

    const heroTitle = document.querySelector(".hero-title");
    const heroSubtitle = document.querySelector(".hero-subtitle");
    const heroBadge = document.querySelector(".hero-badge");
    const scannerTitle = document.querySelector("#scanner .section-title");
    const scannerSub = document.querySelector("#scanner .section-sub");
    const hospitalTitle = document.querySelector("#hospitals .section-title");
    const hospitalSub = document.querySelector("#hospitals .section-sub");
    const tipsTitle = document.querySelector("#tips .section-title");
    const tipsSub = document.querySelector("#tips .section-sub");
    const dashboardTitle = document.querySelector("#dashboard .section-title");
    const dashboardSub = document.querySelector("#dashboard .section-sub");
    const startButtons = [document.querySelector(".hero-btns .btn-primary span"), $("#analyzeBtnText")];

    if (heroTitle) heroTitle.innerHTML = strings.heroTitle;
    if (heroSubtitle) heroSubtitle.textContent = strings.heroSubtitle;
    if (heroBadge) heroBadge.textContent = strings.heroBadge;
    if (scannerTitle) scannerTitle.textContent = strings.scannerTitle;
    if (scannerSub) scannerSub.textContent = strings.scannerSub;
    if (hospitalTitle) hospitalTitle.textContent = strings.hospitalTitle;
    if (hospitalSub) hospitalSub.textContent = strings.hospitalSub;
    if (tipsTitle) tipsTitle.textContent = strings.tipsTitle;
    if (tipsSub) tipsSub.textContent = strings.tipsSub;
    if (dashboardTitle) dashboardTitle.textContent = strings.dashboardTitle;
    if (dashboardSub) dashboardSub.textContent = strings.dashboardSub;
    if (startButtons[0]) startButtons[0].textContent = strings.startScan;
    if (startButtons[1]) startButtons[1].textContent = strings.analyzeEye;
    const viewDashboardBtn = document.querySelector(".hero-btns .btn-outline");
    if (viewDashboardBtn) viewDashboardBtn.textContent = strings.viewDashboard;
  }

  async function fetchJson(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({}));
      throw new Error(errorPayload.error || `Request failed with status ${response.status}`);
    }
    return response.json();
  }

  function updateConfidenceRing(confidence) {
    const radius = 50;
    const circumference = 2 * Math.PI * radius;
    const progress = Math.min(Math.max(confidence, 0), 100) / 100;
    if (elements.confRing) {
      elements.confRing.setAttribute("stroke-dasharray", `${circumference * progress} ${circumference}`);
      elements.confRing.setAttribute("stroke-dashoffset", String(circumference * 0.25));
    }
  }

  function renderProbabilityChart(probabilities) {
    if (!elements.probChart || !window.Chart) return;
    const labels = probabilities.map((item) => item.disease);
    const values = probabilities.map((item) => item.value);

    if (appState.charts.probability) {
      appState.charts.probability.destroy();
    }

    appState.charts.probability = new Chart(elements.probChart, {
      type: "bar",
      data: {
        labels,
        datasets: [{
          label: "Probability %",
          data: values,
          backgroundColor: ["#c62828", "#ef5350", "#8e1c1c", "#f8b4b4"],
          borderRadius: 14,
        }],
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => `${ctx.raw.toFixed(2)}%` } },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { color: getComputedStyle(document.documentElement).getPropertyValue("--muted") },
            grid: { color: "rgba(198, 40, 40, 0.08)" },
          },
          x: {
            ticks: { color: getComputedStyle(document.documentElement).getPropertyValue("--muted") },
            grid: { display: false },
          },
        },
      },
    });
  }

  function renderPrediction(result) {
    appState.latestPrediction = result;
    elements.resultSection.style.display = "block";
    elements.diseaseBadge.textContent = result.disease;
    elements.riskBadge.textContent = `${result.risk} Risk`;
    elements.diseaseTitle.textContent = result.disease;
    elements.diseaseDesc.textContent = result.description;
    elements.recommendation.textContent = result.recommendation;
    elements.confValue.textContent = result.confidence.toFixed(1);
    elements.consultBanner.style.display = result.immediate_consultation ? "flex" : "none";
    updateConfidenceRing(result.confidence);

    elements.causesList.innerHTML = result.possible_causes.map((item) => `<li>${item}</li>`).join("");
    elements.symptomsList.innerHTML = result.symptoms.map((item) => `<li>${item}</li>`).join("");
    renderProbabilityChart(result.probabilities);
    scrollToSection("#resultSection");
  }

  function readCanvasBlob(canvas) {
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
  }

  async function sendImageToEndpoint(endpoint, file, label) {
    const formData = new FormData();
    formData.append("image", file, file.name || "capture.jpg");
    formData.append("patient_name", elements.patientName.value || "Anonymous");
    formData.append("age", elements.patientAge.value || "");
    formData.append("gender", elements.patientGender.value || "");
    formData.append("email", elements.patientEmail.value || "");

    setLoading(true, label);
    try {
      const response = await fetch(endpoint, { method: "POST", body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Prediction failed");
      renderPrediction(result);
      await refreshDashboard();
      showToast(`${result.disease} detected with ${result.confidence.toFixed(1)}% confidence`);
    } finally {
      setLoading(false);
    }
  }

  async function analyzeUploadedImage() {
    if (!appState.currentImageFile) {
      showToast("Choose an eye image first.");
      return;
    }
    await sendImageToEndpoint("/predict", appState.currentImageFile, "Running AI eye scan...");
  }

  async function captureAndAnalyze() {
    if (!appState.webcamStream) {
      showToast("Start the camera first.");
      return;
    }

    const video = elements.webcamVideo;
    const canvas = elements.webcamCanvas;
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await readCanvasBlob(canvas);
    const file = new File([blob], "webcam-capture.jpg", { type: "image/jpeg" });
    await sendImageToEndpoint("/webcam", file, "Analyzing webcam capture...");
  }

  async function startCamera() {
    try {
      appState.webcamStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      elements.webcamVideo.srcObject = appState.webcamStream;
      elements.webcamOverlay.style.display = "none";
      elements.captureBtn.disabled = false;
      showToast("Camera ready.");
    } catch (error) {
      showToast("Camera access was blocked.");
    }
  }

  function stopCamera() {
    if (appState.webcamStream) {
      appState.webcamStream.getTracks().forEach((track) => track.stop());
      appState.webcamStream = null;
    }
    elements.webcamVideo.srcObject = null;
    elements.webcamOverlay.style.display = "grid";
    elements.captureBtn.disabled = true;
  }

  async function loadHospitals(search = "") {
    const query = search ? `?city=${encodeURIComponent(search)}` : "";
    const payload = await fetchJson(`/hospitals${query}`);
    renderHospitals(payload.hospitals || []);
    await refreshDashboard();
  }

  function renderHospitals(hospitals) {
    elements.hospitalsGrid.innerHTML = hospitals.length
      ? hospitals.map((hospital) => `
        <article class="hospital-card in-view">
          <div class="pill">${hospital.rating.toFixed(1)} Rating</div>
          <h3>${hospital.name}</h3>
          <p>${hospital.address}</p>
          <div class="hospital-meta">
            <span class="pill">${hospital.city}</span>
            <span class="pill">${hospital.state}</span>
            <span class="pill">${hospital.distance_km.toFixed(1)} km</span>
            <span class="pill">${hospital.open_hours}</span>
          </div>
          <p><strong>Phone:</strong> ${hospital.phone}</p>
          <div class="hospital-actions">
            <a class="btn-primary btn-sm" href="${hospital.directions_url}" target="_blank" rel="noreferrer">Directions</a>
            <a class="btn-outline btn-sm" href="${hospital.website_url}" target="_blank" rel="noreferrer">Visit Website</a>
          </div>
        </article>
      `).join("")
      : `<div class="hospital-card"><h3>No hospitals found</h3><p>Try a different city, state, or district.</p></div>`;
  }

  async function loadTips() {
    const payload = await fetchJson("/tips");
    appState.tips = payload.tips || [];
    renderTips();
  }

  function renderTips() {
    if (!appState.tips.length) return;
    elements.tipsCarousel.innerHTML = appState.tips
      .map(
        (tip) => `
      <article class="tip-card in-view" data-tip-id="${tip.id}">
        <div class="pill">${tip.category}</div>
        <h3>${tip.title}</h3>
        <p>${tip.tip}</p>
      </article>
    `,
      )
      .join("");

    renderTipDots();
  }

  function renderTipDots() {
    if (!elements.carouselDots) return;
    const visibleCount = Math.min(appState.tips.length, 8);
    elements.carouselDots.innerHTML = Array.from({ length: visibleCount }, (_, index) => `
      <button class="carousel-dot ${index === 0 ? "active" : ""}" data-dot="${index}" aria-label="Show tip ${index + 1}"></button>
    `).join("");
  }

  function moveTipCarousel(direction) {
    const card = elements.tipsCarousel.querySelector(".tip-card");
    if (!card) return;
    const width = card.getBoundingClientRect().width + 18;
    elements.tipsCarousel.scrollBy({ left: direction * width * 1.02, behavior: "smooth" });
  }

  function updateCarouselDots() {
    if (!elements.carouselDots) return;
    const scrollLeft = elements.tipsCarousel.scrollLeft;
    const card = elements.tipsCarousel.querySelector(".tip-card");
    if (!card) return;
    const width = card.getBoundingClientRect().width + 18;
    const activeIndex = Math.round(scrollLeft / width);
    $$(".carousel-dot").forEach((dot, index) => dot.classList.toggle("active", index === activeIndex));
  }

  async function refreshDashboard() {
    const payload = await fetchJson("/stats");
    elements.totalScans.textContent = payload.totalScans;
    elements.healthyEyes.textContent = payload.healthyEyes;
    elements.diseasesDetected.textContent = payload.diseasesDetected;
    elements.hospitalSearches.textContent = payload.hospitalSearches;
    elements.reportsDownloaded.textContent = payload.reportsDownloaded;
    renderCharts(payload);
    renderActivity(payload.recentActivity || []);
  }

  function renderCharts(payload) {
    if (!window.Chart) return;
    if (appState.charts.scanTrend) appState.charts.scanTrend.destroy();
    if (appState.charts.diseaseTrend) appState.charts.diseaseTrend.destroy();

    const labelColor = getComputedStyle(document.documentElement).getPropertyValue("--muted").trim();

    appState.charts.scanTrend = new Chart(elements.scanHistoryChart, {
      type: "line",
      data: {
        labels: payload.scanTrend.map((item) => item.label),
        datasets: [{
          label: "Scans",
          data: payload.scanTrend.map((item) => item.value),
          borderColor: "#c62828",
          backgroundColor: "rgba(198, 40, 40, 0.16)",
          fill: true,
          tension: 0.38,
        }],
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: labelColor }, grid: { display: false } },
          y: { ticks: { color: labelColor }, grid: { color: "rgba(198, 40, 40, 0.08)" } },
        },
      },
    });

    appState.charts.diseaseTrend = new Chart(elements.diseaseChart, {
      type: "doughnut",
      data: {
        labels: payload.diseaseDistribution.map((item) => item.label),
        datasets: [{
          data: payload.diseaseDistribution.map((item) => item.value),
          backgroundColor: ["#c62828", "#ef5350", "#8e1c1c", "#f8b4b4"],
          borderWidth: 0,
        }],
      },
      options: {
        responsive: true,
        cutout: "68%",
        plugins: { legend: { position: "bottom", labels: { color: labelColor } } },
      },
    });
  }

  function renderActivity(items) {
    if (!items.length) {
      elements.activityList.innerHTML = '<div class="activity-item"><div><strong>No activity yet</strong><small>Start your first scan to populate the dashboard.</small></div></div>';
      return;
    }

    elements.activityList.innerHTML = items.map((item) => `
      <div class="activity-item">
        <div>
          <strong>${item.title}</strong>
          <small>${item.subtitle}</small>
        </div>
        <span class="pill">${item.risk}</span>
      </div>
    `).join("");
  }

  function renderTestimonials() {
    const testimonials = [
      { name: "Ananya R.", role: "Patient", quote: "The report felt like a premium clinic summary, and the hospital list helped me book the right appointment quickly." },
      { name: "Dr. Mehta", role: "Ophthalmologist", quote: "VisionScan is a strong triage layer for eye health awareness and patient education." },
      { name: "Rahul S.", role: "Caregiver", quote: "The webcam flow and frame recommendations are polished and easy to use on mobile." },
    ];

    elements.testimonialsGrid.innerHTML = testimonials.map((testimonial) => `
      <article class="testimonial-card in-view">
        <div class="pill">${testimonial.role}</div>
        <h3>${testimonial.name}</h3>
        <p>“${testimonial.quote}”</p>
      </article>
    `).join("");
  }

  async function handleFaceUpload(file) {
    if (!file) return;
    appState.currentFaceFile = file;
    const previewUrl = URL.createObjectURL(file);
    elements.faceImg.src = previewUrl;
    elements.facePreview.style.display = "block";
    elements.detectFaceBtn.disabled = false;
  }

  async function detectFaceShape() {
    if (!appState.currentFaceFile) {
      showToast("Upload a face photo first.");
      return;
    }

    const formData = new FormData();
    formData.append("image", appState.currentFaceFile, appState.currentFaceFile.name || "face.jpg");
    setLoading(true, "Detecting face shape...");
    try {
      const response = await fetch("/face-shape", { method: "POST", body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Face shape detection failed");
      renderFaceShape(result);
      showToast(`${result.face_shape} face detected`);
    } finally {
      setLoading(false);
    }
  }

  function renderFaceShape(result) {
    elements.frameResult.style.display = "block";
    elements.faceShapeBadge.textContent = result.face_shape;
    elements.faceShapeTitle.textContent = `${result.face_shape} Face Shape`;
    elements.faceShapeDesc.textContent = result.description;

    elements.frameRecs.innerHTML = result.preview_images.map((frame) => `
      <article class="frame-preview in-view">
        <div class="frame-preview-swatch" style="background:${frame.swatch}"></div>
        <h4>${frame.label}</h4>
        <p><strong>${result.frame_type}</strong></p>
        <p>${result.frame_color}</p>
        <p>Recommended brands: ${result.brands.join(", ")}</p>
      </article>
    `).join("");

    scrollToSection("#frames");
  }

  async function downloadReport() {
    if (!appState.latestPrediction) {
      showToast("Run a scan before creating a report.");
      return;
    }

    const payload = {
      patient: {
        patient_name: elements.patientName.value || "Anonymous",
        age: elements.patientAge.value || "",
        gender: elements.patientGender.value || "",
        email: elements.patientEmail.value || "",
      },
      result: appState.latestPrediction,
    };

    setLoading(true, "Generating PDF report...");
    try {
      const response = await fetch("/generate-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const blob = await response.blob();
      if (!response.ok) {
        const text = await blob.text();
        const message = text ? JSON.parse(text).error || "Report generation failed" : "Report generation failed";
        throw new Error(message);
      }

      const filename = `VisionScan_Report_${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "")}.pdf`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      showToast("Report downloaded.");
      await refreshDashboard();
    } finally {
      setLoading(false);
    }
  }

  function emailReport() {
    if (!appState.latestPrediction) {
      showToast("Create a report before emailing it.");
      return;
    }

    const patientName = elements.patientName.value || "Patient";
    const subject = encodeURIComponent(`VisionScan Eye Report for ${patientName}`);
    const body = encodeURIComponent(
      `Prediction: ${appState.latestPrediction.disease}\nConfidence: ${appState.latestPrediction.confidence.toFixed(1)}%\nRisk: ${appState.latestPrediction.risk}\nRecommendation: ${appState.latestPrediction.recommendation}`,
    );
    const recipient = encodeURIComponent(elements.patientEmail.value || "");
    window.location.href = `mailto:${recipient}?subject=${subject}&body=${body}`;
  }

  function voiceGuidance() {
    if (!window.speechSynthesis) {
      showToast("Voice guidance is not supported in this browser.");
      return;
    }

    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      showToast("Voice guidance stopped.");
      return;
    }

    const summary = appState.latestPrediction
      ? `VisionScan detected ${appState.latestPrediction.disease} with ${appState.latestPrediction.confidence.toFixed(1)} percent confidence. Risk level is ${appState.latestPrediction.risk}. ${appState.latestPrediction.recommendation}`
      : "Upload an eye image or use the webcam to start a VisionScan analysis.";
    const utterance = new SpeechSynthesisUtterance(summary);
    utterance.rate = 1;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
    showToast("Voice guidance started.");
  }

  function setupObservers() {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.18 },
    );

    $$(".section, .card, .hospital-card, .frame-preview, .testimonial-card, .tip-card, .stat-card").forEach((node) => observer.observe(node));
  }

  function bindEvents() {
    elements.hamburger.addEventListener("click", () => {
      elements.navLinks.classList.toggle("open");
    });

    elements.darkToggle.addEventListener("click", () => {
      const root = document.documentElement;
      const nextTheme = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", nextTheme);
      showToast(`${nextTheme === "dark" ? "Dark" : "Light"} mode enabled`);
    });

    elements.voiceBtn.addEventListener("click", voiceGuidance);

    elements.langSelect.addEventListener("change", (event) => setLanguage(event.target.value));

    elements.fileInput.addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      appState.currentImageFile = file;
      elements.previewImg.src = URL.createObjectURL(file);
      elements.previewContainer.style.display = "block";
      elements.analyzeBtn.disabled = false;
      showToast("Eye image ready for analysis.");
    });

    elements.removeImg.addEventListener("click", () => {
      appState.currentImageFile = null;
      elements.fileInput.value = "";
      elements.previewContainer.style.display = "none";
      elements.analyzeBtn.disabled = true;
    });

    elements.analyzeBtn.addEventListener("click", analyzeUploadedImage);
    elements.startCamBtn.addEventListener("click", startCamera);
    elements.captureBtn.addEventListener("click", captureAndAnalyze);
    elements.newScanBtn.addEventListener("click", () => scrollToSection("#scanner"));
    elements.reportDownloadBtn.addEventListener("click", downloadReport);
    elements.emailReportBtn.addEventListener("click", emailReport);
    elements.searchHospBtn.addEventListener("click", () => loadHospitals(elements.citySearch.value.trim()));
    elements.citySearch.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        loadHospitals(elements.citySearch.value.trim());
      }
    });
    elements.detectFaceBtn.addEventListener("click", detectFaceShape);
    elements.faceInput.addEventListener("change", (event) => handleFaceUpload(event.target.files && event.target.files[0]));

    [elements.uploadZone, elements.faceUploadZone].forEach((zone) => {
      if (!zone) return;
      zone.addEventListener("dragover", (event) => {
        event.preventDefault();
        zone.classList.add("dragover");
      });
      zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
      zone.addEventListener("drop", (event) => {
        event.preventDefault();
        zone.classList.remove("dragover");
        const file = event.dataTransfer.files && event.dataTransfer.files[0];
        if (!file) return;
        if (zone === elements.uploadZone) {
          appState.currentImageFile = file;
          elements.fileInput.files = event.dataTransfer.files;
          elements.previewImg.src = URL.createObjectURL(file);
          elements.previewContainer.style.display = "block";
          elements.analyzeBtn.disabled = false;
        } else {
          handleFaceUpload(file);
          elements.faceInput.files = event.dataTransfer.files;
        }
      });
    });

    elements.tipsPrev.addEventListener("click", () => moveTipCarousel(-1));
    elements.tipsNext.addEventListener("click", () => moveTipCarousel(1));
    elements.tipsCarousel.addEventListener("scroll", () => updateCarouselDots());
    elements.carouselDots.addEventListener("click", (event) => {
      const button = event.target.closest(".carousel-dot");
      if (!button) return;
      const index = Number(button.dataset.dot);
      const card = elements.tipsCarousel.querySelector(".tip-card");
      if (!card) return;
      const width = card.getBoundingClientRect().width + 18;
      elements.tipsCarousel.scrollTo({ left: index * width, behavior: "smooth" });
    });

    document.addEventListener("click", (event) => {
      const navLink = event.target.closest(".nav-link");
      if (navLink) {
        elements.navLinks.classList.remove("open");
      }
    });

    window.addEventListener("beforeunload", stopCamera);
  }

  async function initialize() {
    setLanguage("en");
    renderTestimonials();
    bindEvents();
    setupObservers();

    await Promise.all([
      loadTips(),
      loadHospitals(),
      refreshDashboard(),
    ]).catch((error) => showToast(error.message));

    if (window.Chart) {
      updateConfidenceRing(0);
      renderProbabilityChart([
        { disease: "Cataract", value: 25 },
        { disease: "Diabetic Retinopathy", value: 25 },
        { disease: "Glaucoma", value: 25 },
        { disease: "Normal Eye", value: 25 },
      ]);
    }
  }

  initialize().catch((error) => showToast(error.message));
});
