const PAPER_PRESETS = {
  "100x150": { width: 10, height: 15, label: "10 x 15 cm" },
  a4: { width: 21, height: 29.7, label: "A4" },
  letter: { width: 21.59, height: 27.94, label: "Carta" },
  "130x180": { width: 13, height: 18, label: "13 x 18 cm" }
};

const PHOTO_WIDTH_MM = 30;
const PHOTO_HEIGHT_MM = 40;

const state = {
  image: null,
  imageUrl: "",
  scale: 1,
  minScale: 1,
  offsetX: 0,
  offsetY: 0,
  dragging: false,
  dragStartX: 0,
  dragStartY: 0,
  dragOriginX: 0,
  dragOriginY: 0
};

const imageInput = document.getElementById("imageInput");
const paperSize = document.getElementById("paperSize");
const paperWidth = document.getElementById("paperWidth");
const paperHeight = document.getElementById("paperHeight");
const customPaperFields = document.getElementById("customPaperFields");
const orientation = document.getElementById("orientation");
const copies = document.getElementById("copies");
const spacing = document.getElementById("spacing");
const margin = document.getElementById("margin");
const zoom = document.getElementById("zoom");
const cropStage = document.getElementById("cropStage");
const cropCanvas = document.getElementById("cropCanvas");
const statusText = document.getElementById("statusText");
const sheetInfo = document.getElementById("sheetInfo");
const sheetPreview = document.getElementById("sheetPreview");
const sheetGrid = document.getElementById("sheetGrid");
const printButtons = [
  document.getElementById("printButtonTop"),
  document.getElementById("printButtonBottom")
];

const ctx = cropCanvas.getContext("2d");

function getPaperDimensionsCm() {
  if (paperSize.value === "custom") {
    return {
      width: Number(paperWidth.value) || 21,
      height: Number(paperHeight.value) || 29.7,
      label: "Personalizado"
    };
  }

  return PAPER_PRESETS[paperSize.value];
}

function getOrientedPaperCm() {
  const base = getPaperDimensionsCm();
  if (orientation.value === "landscape") {
    return { width: base.height, height: base.width, label: `${base.label} paisagem` };
  }

  return { width: base.width, height: base.height, label: `${base.label} retrato` };
}

function syncCanvasSize() {
  const rect = cropStage.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cropCanvas.width = Math.round(rect.width * dpr);
  cropCanvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  drawCropPreview();
}

function clampOffsets() {
  if (!state.image) return;

  const viewportWidth = cropStage.clientWidth;
  const viewportHeight = cropStage.clientHeight;
  const drawnWidth = state.image.width * state.scale;
  const drawnHeight = state.image.height * state.scale;

  const minX = Math.min(0, viewportWidth - drawnWidth);
  const minY = Math.min(0, viewportHeight - drawnHeight);

  state.offsetX = Math.min(0, Math.max(minX, state.offsetX));
  state.offsetY = Math.min(0, Math.max(minY, state.offsetY));
}

function drawCropPreview() {
  const width = cropStage.clientWidth;
  const height = cropStage.clientHeight;

  ctx.clearRect(0, 0, width, height);

  if (!state.image) {
    ctx.fillStyle = "#efe4d8";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#766153";
    ctx.font = "600 18px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText("Sua foto aparecerá aqui", width / 2, height / 2);
    return;
  }

  clampOffsets();
  ctx.drawImage(
    state.image,
    state.offsetX,
    state.offsetY,
    state.image.width * state.scale,
    state.image.height * state.scale
  );
}

function updateZoomLimits() {
  if (!state.image) {
    zoom.value = "1";
    return;
  }

  const viewportWidth = cropStage.clientWidth;
  const viewportHeight = cropStage.clientHeight;
  const minScale = Math.max(
    viewportWidth / state.image.width,
    viewportHeight / state.image.height
  );

  state.minScale = minScale;
  const maxScale = minScale * 3;
  zoom.min = String(minScale);
  zoom.max = String(maxScale);
  zoom.step = String((maxScale - minScale) / 200);

  if (state.scale < minScale) {
    state.scale = minScale;
  }

  zoom.value = String(state.scale);
}

function centerImage() {
  if (!state.image) return;

  const viewportWidth = cropStage.clientWidth;
  const viewportHeight = cropStage.clientHeight;
  state.offsetX = (viewportWidth - state.image.width * state.scale) / 2;
  state.offsetY = (viewportHeight - state.image.height * state.scale) / 2;
  clampOffsets();
}

function loadSelectedImage(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      state.image = img;
      state.imageUrl = reader.result;
      updateZoomLimits();
      state.scale = state.minScale;
      centerImage();
      statusText.textContent = "Arraste a foto para ajustar o enquadramento";
      drawCropPreview();
      renderSheet();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function getExportedPhotoDataUrl() {
  if (!state.image) return "";

  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = 900;
  exportCanvas.height = 1200;
  const exportCtx = exportCanvas.getContext("2d");

  const previewWidth = cropStage.clientWidth;
  const previewHeight = cropStage.clientHeight;
  const ratioX = exportCanvas.width / previewWidth;
  const ratioY = exportCanvas.height / previewHeight;

  exportCtx.drawImage(
    state.image,
    state.offsetX * ratioX,
    state.offsetY * ratioY,
    state.image.width * state.scale * ratioX,
    state.image.height * state.scale * ratioY
  );

  return exportCanvas.toDataURL("image/jpeg", 0.95);
}

function setPrintPageSize(widthCm, heightCm) {
  let styleTag = document.getElementById("printPageStyle");
  if (!styleTag) {
    styleTag = document.createElement("style");
    styleTag.id = "printPageStyle";
    document.head.appendChild(styleTag);
  }

  styleTag.textContent = `@page { size: ${widthCm}cm ${heightCm}cm; margin: 0; }`;
}

function renderSheet() {
  const paper = getOrientedPaperCm();
  const paperWidthMm = paper.width * 10;
  const paperHeightMm = paper.height * 10;
  const marginMm = Number(margin.value) || 0;
  const spacingMm = Number(spacing.value) || 0;
  const copiesRequested = Math.max(1, Number(copies.value) || 1);

  setPrintPageSize(paper.width, paper.height);

  sheetPreview.style.aspectRatio = `${paper.width} / ${paper.height}`;
  sheetGrid.innerHTML = "";

  if (!state.image) {
    sheetGrid.innerHTML = '<div class="sheet-empty">Envie uma imagem e a folha será montada automaticamente.</div>';
    sheetInfo.textContent = `${paper.label} selecionado`;
    return;
  }

  const usableWidth = paperWidthMm - marginMm * 2;
  const usableHeight = paperHeightMm - marginMm * 2;
  const cols = Math.max(1, Math.floor((usableWidth + spacingMm) / (PHOTO_WIDTH_MM + spacingMm)));
  const rows = Math.max(1, Math.floor((usableHeight + spacingMm) / (PHOTO_HEIGHT_MM + spacingMm)));
  const capacity = cols * rows;
  const total = Math.min(copiesRequested, capacity);
  const imageUrl = getExportedPhotoDataUrl();

  for (let index = 0; index < total; index += 1) {
    const row = Math.floor(index / cols);
    const col = index % cols;
    const leftMm = marginMm + col * (PHOTO_WIDTH_MM + spacingMm);
    const topMm = marginMm + row * (PHOTO_HEIGHT_MM + spacingMm);

    const frame = document.createElement("div");
    frame.className = "sheet-photo";
    frame.style.left = `${(leftMm / paperWidthMm) * 100}%`;
    frame.style.top = `${(topMm / paperHeightMm) * 100}%`;
    frame.style.width = `${(PHOTO_WIDTH_MM / paperWidthMm) * 100}%`;
    frame.style.height = `${(PHOTO_HEIGHT_MM / paperHeightMm) * 100}%`;

    const img = document.createElement("img");
    img.src = imageUrl;
    img.alt = `Foto 3x4 ${index + 1}`;
    frame.appendChild(img);
    sheetGrid.appendChild(frame);
  }

  const remaining = copiesRequested > capacity ? `, máximo de ${capacity} neste papel` : "";
  sheetInfo.textContent = `${total} foto(s), ${cols} coluna(s) x ${rows} linha(s)${remaining}`;
}

function updateCustomFields() {
  customPaperFields.classList.toggle("hidden", paperSize.value !== "custom");
  renderSheet();
}

function startDrag(clientX, clientY) {
  if (!state.image) return;

  state.dragging = true;
  state.dragStartX = clientX;
  state.dragStartY = clientY;
  state.dragOriginX = state.offsetX;
  state.dragOriginY = state.offsetY;
  cropCanvas.classList.add("dragging");
}

function moveDrag(clientX, clientY) {
  if (!state.dragging) return;

  state.offsetX = state.dragOriginX + (clientX - state.dragStartX);
  state.offsetY = state.dragOriginY + (clientY - state.dragStartY);
  drawCropPreview();
  renderSheet();
}

function endDrag() {
  state.dragging = false;
  cropCanvas.classList.remove("dragging");
}

imageInput.addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) {
    loadSelectedImage(file);
  }
});

paperSize.addEventListener("change", updateCustomFields);
paperWidth.addEventListener("input", renderSheet);
paperHeight.addEventListener("input", renderSheet);
orientation.addEventListener("change", renderSheet);
copies.addEventListener("input", renderSheet);
spacing.addEventListener("input", renderSheet);
margin.addEventListener("input", renderSheet);

zoom.addEventListener("input", () => {
  if (!state.image) return;

  const previousScale = state.scale;
  const nextScale = Number(zoom.value);
  const centerX = cropStage.clientWidth / 2;
  const centerY = cropStage.clientHeight / 2;
  const imagePointX = (centerX - state.offsetX) / previousScale;
  const imagePointY = (centerY - state.offsetY) / previousScale;

  state.scale = nextScale;
  state.offsetX = centerX - imagePointX * nextScale;
  state.offsetY = centerY - imagePointY * nextScale;
  drawCropPreview();
  renderSheet();
});

cropCanvas.addEventListener("mousedown", (event) => {
  startDrag(event.clientX, event.clientY);
});

window.addEventListener("mousemove", (event) => {
  moveDrag(event.clientX, event.clientY);
});

window.addEventListener("mouseup", endDrag);
cropCanvas.addEventListener("mouseleave", endDrag);

cropCanvas.addEventListener("touchstart", (event) => {
  const touch = event.touches[0];
  if (!touch) return;
  startDrag(touch.clientX, touch.clientY);
}, { passive: true });

window.addEventListener("touchmove", (event) => {
  const touch = event.touches[0];
  if (!touch) return;
  moveDrag(touch.clientX, touch.clientY);
}, { passive: true });

window.addEventListener("touchend", endDrag);

printButtons.forEach((button) => {
  button.addEventListener("click", () => window.print());
});

window.addEventListener("resize", () => {
  if (state.image) {
    updateZoomLimits();
    centerImage();
  }
  syncCanvasSize();
  renderSheet();
});

syncCanvasSize();
renderSheet();
