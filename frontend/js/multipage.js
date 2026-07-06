document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page || "home";

  const state = {
    prediction: loadJson("visionscan:lastPrediction", null),
    tips: [],
    stream: null,
  };

  function $(selector, root = document) {
    return root.querySelector(selector);
  }

  function $$(selector, root = document) {
    return Array.from(root.querySelectorAll(selector));
  }

  function on(element, eventName, handler) {
    if (element) element.addEventListener(eventName, handler);
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function fetchJson(url, options = {}) {
    return fetch(url, options).then(async (response) => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Request failed: ${response.status}`);
      return payload;
    });
  }

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function scrollToSection(selector) {
    const target = document.querySelector(selector);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  window.scrollToSection = scrollToSection;

  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("visionscan:theme", theme);
  }

  function toggleMenu() {
    const nav = $("#siteNav");
    if (nav) nav.classList.toggle("open");
  }

  function setActiveNav() {
    const current = location.pathname.split("/").pop() || "home.html";
    $$("[data-nav]").forEach((link) => {
      const href = link.getAttribute("href") || "";
      link.classList.toggle("active", href === current || (current === "" && href === "home.html"));
    });
  }

  function wireCommonShell() {
    const theme = localStorage.getItem("visionscan:theme") || "light";
    setTheme(theme);

    on($("#themeToggle"), "click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      setTheme(next);
      showToast(next === "dark" ? "Dark mode enabled" : "Light mode enabled");
    });

    on($("#menuToggle"), "click", toggleMenu);

    $$("a[href^='#']").forEach((anchor) => {
      on(anchor, "click", (event) => {
        const href = anchor.getAttribute("href") || "";
        if (href.length > 1) {
          event.preventDefault();
          scrollToSection(href);
        }
      });
    });

    setActiveNav();
  }

  function updateLoading(show, text) {
    const overlay = $("#loadingOverlay");
    const label = $("#loadingText");
    const bar = $("#loadingBar");
    if (!overlay) return;
    if (show) {
      overlay.style.display = "grid";
      if (label) label.textContent = text || "Analyzing scan...";
      if (bar) bar.style.width = "36%";
      return;
    }
    if (bar) bar.style.width = "100%";
    setTimeout(() => {
      overlay.style.display = "none";
      if (bar) bar.style.width = "0";
    }, 220);
  }

  function renderPrediction(result) {
    state.prediction = result;
    saveJson("visionscan:lastPrediction", result);

    const disease = $("#diseaseName");
    const confidence = $("#confidenceScore");
    const risk = $("#riskLevel");
    const description = $("#diseaseDescription");
    const causes = $("#possibleCauses");
    const symptoms = $("#symptomsList");
    const action = $("#recommendedAction");
    const alert = $("#consultationBadge");
    const probabilityList = $("#probabilityList");

    if (disease) disease.textContent = result.disease;
    if (confidence) confidence.textContent = `${result.confidence.toFixed(1)}%`;
    if (risk) risk.textContent = result.risk;
    if (description) description.textContent = result.description;
    if (action) action.textContent = result.recommendation;
    if (alert) alert.style.display = result.immediate_consultation ? "flex" : "none";
    if (causes) causes.innerHTML = result.possible_causes.map((item) => `<li>${item}</li>`).join("");
    if (symptoms) symptoms.innerHTML = result.symptoms.map((item) => `<li>${item}</li>`).join("");
    if (probabilityList) {
      probabilityList.innerHTML = result.probabilities
        .map((item) => `<div class="prob-row"><span>${item.disease}</span><strong>${item.value.toFixed(1)}%</strong></div>`)
        .join("");
    }

    const historyCard = $("#latestHistory");
    if (historyCard) {
      historyCard.innerHTML = `
        <div class="pill">Latest scan</div>
        <h3>${result.disease}</h3>
        <p>Confidence ${result.confidence.toFixed(1)}% · Risk ${result.risk}</p>
        <p>${result.recommendation}</p>
      `;
    }
  }

  async function uploadScan(endpoint, file) {
    if (!file) {
      showToast("Choose an image first.");
      return;
    }

    const formData = new FormData();
    formData.append("image", file, file.name || "scan.jpg");

    updateLoading(true, endpoint === "/face-shape" ? "Detecting face shape..." : "Running AI eye scan...");
    try {
      const response = await fetch(endpoint, { method: "POST", body: formData });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Request failed");
      return payload;
    } finally {
      updateLoading(false);
    }
  }

  function wireScannerPage() {
    const eyeInput = $("#eyeUpload");
    const eyePreview = $("#eyePreview");
    const scanButton = $("#scanBtn");
    const cameraButton = $("#startCameraBtn");
    const captureButton = $("#captureBtn");
    const video = $("#cameraVideo");
    const canvas = $("#cameraCanvas");
    const resultPanel = $("#scannerResult");

    let currentFile = null;

    on(eyeInput, "change", (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      currentFile = file;
      if (eyePreview) eyePreview.src = URL.createObjectURL(file);
      if (scanButton) scanButton.disabled = false;
      if (resultPanel) resultPanel.style.display = "block";
    });

    on(scanButton, "click", async () => {
      const result = await uploadScan("/predict", currentFile);
      if (result) {
        renderPrediction(result);
        showToast(`${result.disease} detected`);
      }
    });

    on(cameraButton, "click", async () => {
      try {
        state.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
        if (video) video.srcObject = state.stream;
        const overlay = $("#cameraOverlay");
        if (overlay) overlay.style.display = "none";
        if (captureButton) captureButton.disabled = false;
      } catch {
        showToast("Camera access was blocked.");
      }
    });

    on(captureButton, "click", async () => {
      if (!state.stream || !video || !canvas) return;
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
      const result = await uploadScan("/webcam", new File([blob], "webcam.jpg", { type: "image/jpeg" }));
      if (result) {
        renderPrediction(result);
        showToast(`${result.disease} detected from webcam`);
      }
    });
  }

  function wireReportPage() {
    const latest = $("#latestHistory");
    const historyGrid = $("#historyGrid");
    const downloadBtn = $("#downloadPdfBtn");
    const patientName = $("#reportName");
    const patientAge = $("#reportAge");
    const patientGender = $("#reportGender");
    const patientEmail = $("#reportEmail");

    if (state.prediction) renderPrediction(state.prediction);
    else if (latest) latest.innerHTML = '<p class="muted">Run a scan first to generate your latest report summary.</p>';

    fetchJson("/history?limit=12").then((payload) => {
      if (!historyGrid) return;
      const items = payload.history || [];
      historyGrid.innerHTML = items.length
        ? items
            .map(
              (entry) => `
                <article class="history-card card">
                  <div class="pill">${entry.disease}</div>
                  <h3>${entry.patient_name || "Anonymous"}</h3>
                  <p>${entry.created_at.replace("T", " ").slice(0, 19)}</p>
                  <p>Confidence ${Number(entry.confidence).toFixed(1)}% · Risk ${entry.risk}</p>
                </article>
              `,
            )
            .join("")
        : '<div class="card"><p>No scan history yet.</p></div>';
    });

    on(downloadBtn, "click", async () => {
      if (!state.prediction) {
        showToast("Run a scan before downloading a report.");
        return;
      }

      updateLoading(true, "Generating PDF report...");
      try {
        const response = await fetch("/generate-report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            patient: {
              patient_name: patientName ? patientName.value || "Anonymous" : "Anonymous",
              age: patientAge ? patientAge.value || "" : "",
              gender: patientGender ? patientGender.value || "" : "",
              email: patientEmail ? patientEmail.value || "" : "",
            },
            result: state.prediction,
          }),
        });

        const blob = await response.blob();
        if (!response.ok) throw new Error((await blob.text()) || "Report download failed");
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "VisionScan_Report.pdf";
        link.click();
        URL.revokeObjectURL(url);
        showToast("Report downloaded.");
      } finally {
        updateLoading(false);
      }
    });
  }

  function wireHospitalsPage() {
    const stateInput = $("#stateSearch");
    const districtInput = $("#districtSearch");
    const cityInput = $("#citySearch");
    const searchBtn = $("#searchHospitalsBtn");
    const grid = $("#hospitalGrid");

    async function renderHospitals() {
      const params = new URLSearchParams();
      if (stateInput && stateInput.value.trim()) params.set("state", stateInput.value.trim());
      if (districtInput && districtInput.value.trim()) params.set("district", districtInput.value.trim());
      if (cityInput && cityInput.value.trim()) params.set("city", cityInput.value.trim());

      const payload = await fetchJson(`/hospitals?${params.toString()}`);
      if (!grid) return;
      const hospitals = payload.hospitals || [];
      grid.innerHTML = hospitals.length
        ? hospitals
            .map(
              (hospital) => `
                <article class="hospital-card card">
                  <div class="pill">${hospital.rating.toFixed(1)} Rating</div>
                  <h3>${hospital.name}</h3>
                  <p>${hospital.address}</p>
                  <div class="meta-row">
                    <span>${hospital.state}</span>
                    <span>${hospital.district}</span>
                    <span>${hospital.distance_km.toFixed(1)} km</span>
                  </div>
                  <p><strong>Phone:</strong> ${hospital.phone}</p>
                  <div class="action-row">
                    <a class="btn-primary btn-sm" href="${hospital.directions_url}" target="_blank" rel="noreferrer">Google Maps</a>
                    <a class="btn-outline btn-sm" href="${hospital.website_url}" target="_blank" rel="noreferrer">Visit Website</a>
                  </div>
                </article>
              `,
            )
            .join("")
        : '<div class="card"><p>No hospitals found for that search.</p></div>';
    }

    on(searchBtn, "click", renderHospitals);
    [stateInput, districtInput, cityInput].forEach((input) => on(input, "keydown", (event) => event.key === "Enter" && renderHospitals()));
    renderHospitals();
  }

  function wireFramesPage() {
    const faceInput = $("#faceUpload");
    const facePreview = $("#facePreview");
    const detectBtn = $("#detectShapeBtn");
    const result = $("#frameResult");
    let currentFace = null;

    on(faceInput, "change", (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      currentFace = file;
      if (facePreview) facePreview.src = URL.createObjectURL(file);
      if (detectBtn) detectBtn.disabled = false;
      if (result) result.style.display = "block";
    });

    on(detectBtn, "click", async () => {
      const payload = await uploadScan("/face-shape", currentFace);
      if (!payload) return;
      const shape = $("#faceShapeName");
      const details = $("#faceShapeDetails");
      const recommendations = $("#frameRecommendations");
      if (shape) shape.textContent = payload.face_shape;
      if (details) details.textContent = payload.description;
      if (recommendations) {
        recommendations.innerHTML = payload.preview_images
          .map(
            (item) => `
              <article class="frame-preview card">
                <div class="frame-preview-swatch" style="background:${item.swatch}"></div>
                <h3>${item.label}</h3>
                <p>${payload.frame_type}</p>
                <p>${payload.frame_color}</p>
                <div class="pill">${payload.brands.join(" • ")}</div>
              </article>
            `,
          )
          .join("");
      }
      showToast(`${payload.face_shape} face detected`);
    });
  }

  function wireTipsPage() {
    const grid = $("#tipsGrid");
    fetchJson("/tips").then((payload) => {
      state.tips = payload.tips || [];
      if (!grid) return;
      grid.innerHTML = state.tips
        .map(
          (tip) => `
            <article class="tip-card card">
              <div class="pill">${tip.category}</div>
              <h3>${tip.title}</h3>
              <p>${tip.tip}</p>
            </article>
          `,
        )
        .join("");
    });
  }

  function wireContactPage() {
    const form = $("#contactForm");
    on(form, "submit", (event) => {
      event.preventDefault();
      const name = $("#contactName")?.value || "";
      const email = $("#contactEmail")?.value || "";
      const message = $("#contactMessage")?.value || "";
      const subject = encodeURIComponent(`VisionScan contact from ${name || "visitor"}`);
      const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\n\n${message}`);
      window.location.href = `mailto:hello@visionscan.health?subject=${subject}&body=${body}`;
    });
  }

  function wireHomePage() {
    const counters = $$("[data-count]");
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = Number(el.dataset.count || 0);
        const start = performance.now();
        const duration = 1200;
        const tick = (now) => {
          const progress = Math.min((now - start) / duration, 1);
          el.textContent = String(Math.floor(target * progress));
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        observer.unobserve(el);
      });
    }, { threshold: 0.5 });

    counters.forEach((counter) => observer.observe(counter));
  }

  function wireAboutPage() {}

  function init() {
    wireCommonShell();
    wireHomePage();

    if (page === "scanner") wireScannerPage();
    if (page === "report") wireReportPage();
    if (page === "hospitals") wireHospitalsPage();
    if (page === "frames") wireFramesPage();
    if (page === "tips") wireTipsPage();
    if (page === "contact") wireContactPage();
    if (page === "about") wireAboutPage();
  }

  init();
});
