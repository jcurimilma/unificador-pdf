"use strict";

const { PDFDocument } = window.PDFLib;

// Estado centralizado
const state = {
  items: [], // { id, file, pageCount, sizeBytes }
};

// Referencias al DOM
const dom = {
  dropzone: document.getElementById("dropzone"),
  fileInput: document.getElementById("fileInput"),
  fileStatus: document.getElementById("fileStatus"),
  fileStatusSpinner: document.getElementById("fileStatusSpinner"),
  fileStatusText: document.getElementById("fileStatusText"),
  fileList: document.getElementById("fileList"),
  btnSortNatural: document.getElementById("btnSortNatural"),
  btnReverse: document.getElementById("btnReverse"),
  btnClear: document.getElementById("btnClear"),
  btnMerge: document.getElementById("btnMerge"),
  outputFilename: document.getElementById("outputFilename"),
  totalFiles: document.getElementById("totalFiles"),
  totalPages: document.getElementById("totalPages"),
  totalSize: document.getElementById("totalSize"),
  status: document.getElementById("status"),
  statusSpinner: document.getElementById("statusSpinner"),
  statusText: document.getElementById("statusText"),
};

function init() {
  dom.dropzone.addEventListener("click", (event) => {
    if (event.target === dom.fileInput) return;
    openFilePicker();
  });
  dom.dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openFilePicker();
    }
  });

  dom.fileInput.addEventListener("change", (e) => handleFiles(e.target.files));
  dom.fileInput.addEventListener("cancel", () => setFileStatus(""));

  dom.dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dom.dropzone.classList.add("dragover");
  });

  dom.dropzone.addEventListener("dragleave", () => {
    dom.dropzone.classList.remove("dragover");
  });

  dom.dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dom.dropzone.classList.remove("dragover");
    handleFiles(e.dataTransfer.files);
  });

  dom.btnSortNatural.addEventListener("click", sortNatural);
  dom.btnReverse.addEventListener("click", reverseOrder);
  dom.btnClear.addEventListener("click", clearAll);
  dom.btnMerge.addEventListener("click", mergePDFs);
  dom.fileList.addEventListener("click", handleItemActions);
}

function openFilePicker() {
  setFileStatus("Esperando selección de archivos...", true);
  dom.fileInput.click();
}

async function handleFiles(fileList) {
  const pdfFiles = Array.from(fileList).filter(
    (file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
  );

  if (pdfFiles.length === 0) {
    dom.fileInput.value = "";
    setFileStatus("");
    return;
  }

  setStatus("");
  setFileStatus("Cargando archivos...", true);
  let lastError = "";

  for (const file of pdfFiles) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: false });
      state.items.push({
        id: crypto.randomUUID(),
        file,
        pageCount: pdfDoc.getPageCount(),
        sizeBytes: file.size,
      });
    } catch (err) {
      console.warn(`Archivo omitido (${file.name}):`, err);
      lastError = `No se pudo leer "${file.name}" (puede estar dañado o tener contraseña).`;
    }
  }

  dom.fileInput.value = "";
  sortNatural();
  setFileStatus(lastError, false);
}

function sortNatural() {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  state.items.sort((a, b) => collator.compare(a.file.name, b.file.name));
  render();
}

function reverseOrder() {
  state.items.reverse();
  render();
}

function clearAll() {
  state.items = [];
  setStatus("");
  render();
}

function handleItemActions(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const index = Number(button.dataset.index);
  const action = button.dataset.action;

  if (action === "up" && index > 0) {
    [state.items[index - 1], state.items[index]] = [state.items[index], state.items[index - 1]];
  } else if (action === "down" && index < state.items.length - 1) {
    [state.items[index + 1], state.items[index]] = [state.items[index], state.items[index + 1]];
  } else if (action === "remove") {
    state.items.splice(index, 1);
  }

  render();
}

function render() {
  dom.fileList.innerHTML = "";

  const count = state.items.length;
  dom.btnClear.disabled = count === 0;
  dom.btnMerge.disabled = count < 2;

  const totalPages = state.items.reduce((acc, item) => acc + item.pageCount, 0);
  const totalBytes = state.items.reduce((acc, item) => acc + item.sizeBytes, 0);

  dom.totalFiles.textContent = count;
  dom.totalPages.textContent = totalPages;
  dom.totalSize.textContent = formatBytes(totalBytes);

  if (count === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "Aún no has agregado documentos PDF.";
    dom.fileList.appendChild(empty);
    return;
  }

  state.items.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "file-item";

    const meta = document.createElement("div");
    meta.className = "file-meta";

    const title = document.createElement("span");
    title.className = "file-name";

    const indexTag = document.createElement("span");
    indexTag.className = "file-index";
    indexTag.textContent = `#${String(index + 1).padStart(2, "0")}`;

    title.appendChild(indexTag);
    title.appendChild(document.createTextNode(item.file.name));

    const details = document.createElement("span");
    details.className = "file-details";
    const pageLabel = item.pageCount === 1 ? "1 página" : `${item.pageCount} páginas`;
    details.textContent = `${pageLabel} · ${formatBytes(item.sizeBytes)}`;

    meta.append(title, details);

    const actions = document.createElement("div");
    actions.className = "item-actions";
    actions.innerHTML = `
      <button type="button" class="icon-btn" data-action="up" data-index="${index}" title="Mover arriba" aria-label="Mover arriba">↑</button>
      <button type="button" class="icon-btn" data-action="down" data-index="${index}" title="Mover abajo" aria-label="Mover abajo">↓</button>
      <button type="button" class="icon-btn btn-del" data-action="remove" data-index="${index}" title="Eliminar" aria-label="Eliminar">✕</button>
    `;

    li.append(meta, actions);
    dom.fileList.appendChild(li);
  });
}

async function mergePDFs() {
  if (state.items.length < 2) return;

  dom.btnMerge.disabled = true;
  setStatus("Uniendo páginas localmente...", false, true);

  try {
    const mergedPdf = await PDFDocument.create();

    for (const item of state.items) {
      const bytes = await item.file.arrayBuffer();
      const sourcePdf = await PDFDocument.load(bytes);
      const copiedPages = await mergedPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());
      copiedPages.forEach((page) => mergedPdf.addPage(page));
    }

    const finalBytes = await mergedPdf.save();
    const safeName = sanitizeFilename(dom.outputFilename.value);
    downloadBlob(finalBytes, `${safeName}.pdf`);

    setStatus(`¡Listo! Se descargó "${safeName}.pdf" correctamente.`);
  } catch (error) {
    console.error("Error al unir PDFs:", error);
    setStatus("Ocurrió un error al unir los documentos.", true);
  } finally {
    dom.btnMerge.disabled = state.items.length < 2;
  }
}

function sanitizeFilename(rawName) {
  const cleaned = rawName
    .trim()
    .replace(/\.pdf$/i, "")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_");
  return cleaned || "documento_unido";
}

function formatBytes(bytes) {
  if (bytes === 0) return "0 KB";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function downloadBlob(bytes, filename) {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function setStatus(message, isError = false, isLoading = false) {
  dom.statusText.textContent = message;
  dom.status.classList.toggle("error", isError);
  dom.statusSpinner.hidden = !isLoading;
}

function setFileStatus(message, isLoading = false) {
  dom.fileStatusText.textContent = message;
  dom.fileStatus.classList.toggle("error", !isLoading && Boolean(message));
  dom.fileStatus.hidden = !message;
  dom.fileStatusSpinner.hidden = !isLoading;
}

init();