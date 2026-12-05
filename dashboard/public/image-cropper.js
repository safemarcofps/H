import { state } from './state.js';
import { api, escapeHtml, icon, notify } from './core.js';

const app = document.querySelector('#app');
const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export function selectBotImage(kind, trigger, onUpload) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/gif,image/webp';
  input.hidden = true;
  document.body.append(input);
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (file) await openImageCropper(kind, file, trigger, onUpload);
  }, { once: true });
  input.addEventListener('cancel', () => input.remove(), { once: true });
  input.click();
}

async function openImageCropper(kind, file, trigger, onUpload) {
  if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)) {
    notify('Choose a PNG, JPEG, GIF, or WebP image.', true);
    return;
  }
  if (file.size > MAX_SOURCE_BYTES) {
    notify('Choose an image smaller than 15 MB.', true);
    return;
  }
  closeImageCropper();
  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('The selected image could not be opened.'));
      image.src = imageUrl;
    });
  } catch (error) {
    URL.revokeObjectURL(imageUrl);
    notify(error.message, true);
    return;
  }
  if (image.naturalWidth > 12000 || image.naturalHeight > 12000 || image.naturalWidth * image.naturalHeight > 40000000) {
    URL.revokeObjectURL(imageUrl);
    notify('Choose an image below 12,000 px per side and 40 megapixels.', true);
    return;
  }
  state.imageCropper = {
    kind,
    fileName: file.name,
    image,
    imageUrl,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    drag: null,
    trigger,
    onUpload,
    previousOverflow: document.body.style.overflow,
  };
  renderCropper();
}

function cropGeometry(kind) {
  return kind === 'avatar'
    ? { x: 170, y: 20, width: 560, height: 560, outputWidth: 512, outputHeight: 512 }
    : { x: 30, y: 140, width: 840, height: 280, outputWidth: 960, outputHeight: 320 };
}

function renderCropper() {
  const cropper = state.imageCropper;
  if (!cropper) return;
  app.insertAdjacentHTML('beforeend', `
    <div class="crop-modal-backdrop" id="crop-modal-backdrop">
      <section class="crop-dialog" role="dialog" aria-modal="true" aria-labelledby="crop-title">
        <header class="crop-dialog-header">
          <div><span class="eyebrow">Image preview</span><h2 id="crop-title">Crop bot ${escapeHtml(cropper.kind)}</h2></div>
          <button class="icon-button" id="crop-close" type="button" aria-label="Close image cropper">${icon('close', 19)}</button>
        </header>
        <p class="crop-file-name">${escapeHtml(cropper.fileName)}</p>
        <canvas id="crop-canvas" class="crop-canvas" width="900" height="600" role="img" aria-label="${cropper.kind === 'avatar' ? 'Square avatar crop preview' : 'Wide banner crop preview'}"></canvas>
        <div class="crop-controls">
          <label for="crop-zoom">Zoom</label>
          <input id="crop-zoom" type="range" min="1" max="3" step="0.01" value="1">
          <button class="secondary-button" id="crop-reset" type="button">${icon('refresh', 15)} Reset</button>
        </div>
        <p class="crop-help">Drag the image to reposition it. Only the framed area is uploaded. GIFs are flattened to a still image.</p>
        <p class="crop-error" id="crop-error" role="alert"></p>
        <footer class="crop-actions">
          <button class="secondary-button" id="crop-cancel" type="button">Cancel</button>
          <button class="primary-button" id="crop-apply" type="button">${icon('upload', 16)} Apply crop &amp; upload</button>
        </footer>
      </section>
    </div>`);
  const shell = app.querySelector('.app-shell');
  if (shell) shell.inert = true;
  document.body.style.overflow = 'hidden';

  const canvas = app.querySelector('#crop-canvas');
  const zoom = app.querySelector('#crop-zoom');
  const render = () => drawImageCrop(canvas);
  zoom.addEventListener('input', () => {
    cropper.zoom = Number(zoom.value);
    render();
  });
  canvas.addEventListener('pointerdown', event => {
    const bounds = canvas.getBoundingClientRect();
    cropper.drag = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      offsetX: cropper.offsetX,
      offsetY: cropper.offsetY,
      scaleX: canvas.width / bounds.width,
      scaleY: canvas.height / bounds.height,
    };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', event => {
    if (!cropper.drag || cropper.drag.pointerId !== event.pointerId) return;
    cropper.offsetX = cropper.drag.offsetX + (event.clientX - cropper.drag.x) * cropper.drag.scaleX;
    cropper.offsetY = cropper.drag.offsetY + (event.clientY - cropper.drag.y) * cropper.drag.scaleY;
    render();
  });
  const stopDragging = event => {
    if (cropper.drag?.pointerId !== event.pointerId) return;
    cropper.drag = null;
    canvas.classList.remove('dragging');
  };
  canvas.addEventListener('pointerup', stopDragging);
  canvas.addEventListener('pointercancel', stopDragging);
  app.querySelector('#crop-reset').addEventListener('click', () => {
    cropper.zoom = 1;
    cropper.offsetX = 0;
    cropper.offsetY = 0;
    zoom.value = '1';
    render();
  });
  app.querySelector('#crop-apply').addEventListener('click', applyImageCrop);
  app.querySelector('#crop-cancel').addEventListener('click', closeImageCropper);
  app.querySelector('#crop-close').addEventListener('click', closeImageCropper);
  app.querySelector('#crop-modal-backdrop').addEventListener('click', event => {
    if (event.target.id === 'crop-modal-backdrop') closeImageCropper();
  });
  cropper.escapeHandler = event => {
    if (event.key === 'Escape') {
      closeImageCropper();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...app.querySelectorAll('#crop-modal-backdrop button:not(:disabled), #crop-modal-backdrop input:not(:disabled)')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  document.addEventListener('keydown', cropper.escapeHandler);
  drawImageCrop(canvas);
  app.querySelector('#crop-cancel').focus();
}

function imagePlacement(cropper) {
  const geometry = cropGeometry(cropper.kind);
  const scale = Math.max(
    geometry.width / cropper.image.naturalWidth,
    geometry.height / cropper.image.naturalHeight,
  ) * cropper.zoom;
  const imageWidth = cropper.image.naturalWidth * scale;
  const imageHeight = cropper.image.naturalHeight * scale;
  const maxOffsetX = Math.max(0, (imageWidth - geometry.width) / 2);
  const maxOffsetY = Math.max(0, (imageHeight - geometry.height) / 2);
  cropper.offsetX = Math.max(-maxOffsetX, Math.min(maxOffsetX, cropper.offsetX));
  cropper.offsetY = Math.max(-maxOffsetY, Math.min(maxOffsetY, cropper.offsetY));
  return {
    geometry,
    scale,
    imageX: geometry.x + (geometry.width - imageWidth) / 2 + cropper.offsetX,
    imageY: geometry.y + (geometry.height - imageHeight) / 2 + cropper.offsetY,
    imageWidth,
    imageHeight,
  };
}

function drawImageCrop(canvas) {
  const cropper = state.imageCropper;
  if (!cropper || !canvas) return;
  const context = canvas.getContext('2d');
  const { geometry, imageX, imageY, imageWidth, imageHeight } = imagePlacement(cropper);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#08090c';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.beginPath();
  context.rect(geometry.x, geometry.y, geometry.width, geometry.height);
  context.clip();
  context.drawImage(cropper.image, imageX, imageY, imageWidth, imageHeight);
  context.restore();
  context.fillStyle = 'rgba(0, 0, 0, .62)';
  context.fillRect(0, 0, canvas.width, geometry.y);
  context.fillRect(0, geometry.y + geometry.height, canvas.width, canvas.height - geometry.y - geometry.height);
  context.fillRect(0, geometry.y, geometry.x, geometry.height);
  context.fillRect(geometry.x + geometry.width, geometry.y, canvas.width - geometry.x - geometry.width, geometry.height);
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2;
  context.strokeRect(geometry.x + 1, geometry.y + 1, geometry.width - 2, geometry.height - 2);
}

export function closeImageCropper() {
  const cropper = state.imageCropper;
  if (!cropper) return;
  document.removeEventListener('keydown', cropper.escapeHandler);
  URL.revokeObjectURL(cropper.imageUrl);
  app.querySelector('#crop-modal-backdrop')?.remove();
  const shell = app.querySelector('.app-shell');
  if (shell) shell.inert = false;
  document.body.style.overflow = cropper.previousOverflow || '';
  state.imageCropper = null;
  if (cropper.trigger?.isConnected) cropper.trigger.focus();
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not prepare the cropped image.')), type, quality);
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string'
      ? resolve(reader.result)
      : reject(new Error('Could not prepare the cropped image.'));
    reader.onerror = () => reject(new Error('Could not prepare the cropped image.'));
    reader.readAsDataURL(blob);
  });
}

async function applyImageCrop() {
  const cropper = state.imageCropper;
  if (!cropper) return;
  const button = app.querySelector('#crop-apply');
  const errorElement = app.querySelector('#crop-error');
  button.disabled = true;
  button.textContent = 'Preparing image…';
  errorElement.textContent = '';
  try {
    const { geometry, scale, imageX, imageY } = imagePlacement(cropper);
    const sourceWidth = geometry.width / scale;
    const sourceHeight = geometry.height / scale;
    const sourceX = Math.max(0, Math.min(cropper.image.naturalWidth - sourceWidth, (geometry.x - imageX) / scale));
    const sourceY = Math.max(0, Math.min(cropper.image.naturalHeight - sourceHeight, (geometry.y - imageY) / scale));
    const output = document.createElement('canvas');
    output.width = geometry.outputWidth;
    output.height = geometry.outputHeight;
    const context = output.getContext('2d');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(cropper.image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, output.width, output.height);
    let blob = await canvasToBlob(output, 'image/png');
    if (blob.size > MAX_UPLOAD_BYTES) blob = await canvasToBlob(output, 'image/webp', 0.9);
    if (blob.size > MAX_UPLOAD_BYTES) throw new Error('The cropped image is still larger than 4 MB.');
    button.textContent = 'Uploading…';
    await api('/api/admin/bot/assets', {
      method: 'PATCH',
      body: JSON.stringify({ kind: cropper.kind, dataUrl: await blobToDataUrl(blob) }),
    });
    const { kind, onUpload } = cropper;
    closeImageCropper();
    notify(`Bot ${kind} updated.`);
    await onUpload?.();
  } catch (error) {
    errorElement.textContent = error.message;
    button.disabled = false;
    button.innerHTML = `${icon('upload', 16)} Apply crop &amp; upload`;
  }
}
