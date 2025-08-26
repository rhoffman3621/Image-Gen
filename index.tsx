/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import {GoogleGenAI, GeneratedImage, PersonGeneration} from '@google/genai';

const ai = new GoogleGenAI({apiKey: process.env.API_KEY});

// -------------------- CHOOSE AN IMAGEN MODEL -------------------------------------------------
const selectedModel = 'imagen-4.0-generate-001';
// const selectedModel = 'imagen-4.0-ultra-generate-001';
// const selectedModel = 'imagen-4.0-fast-generate-001';
// const selectedModel = 'imagen-3.0-generate-002';

const promptInput = document.getElementById('prompt-input') as HTMLTextAreaElement;
const generateButton = document.getElementById('generate-button') as HTMLButtonElement;
const loadingSpinner = document.getElementById('loading-spinner') as HTMLDivElement;
const imageGallery = document.getElementById('image-gallery') as HTMLDivElement;
const fullscreenModal = document.getElementById('fullscreen-modal') as HTMLDivElement;
const fullscreenImage = document.getElementById('fullscreen-image') as HTMLImageElement;
const closeModalButton = document.querySelector('.close-button') as HTMLSpanElement;
const aspectRatioSelect = document.getElementById('aspect-ratio-select') as HTMLSelectElement;
const prevButton = document.getElementById('prev-button') as HTMLSpanElement;
const nextButton = document.getElementById('next-button') as HTMLSpanElement;


// --- STATE MANAGEMENT ---
let galleryImages: { src: string; alt: string; }[] = [];
let currentImageIndex = -1;

// --- MODAL AND IMAGE ACTION FUNCTIONS ---

// Function to handle image download or share
async function downloadImage(src: string, filename: string) {
    try {
        // Convert data URL to blob -> file
        const response = await fetch(src);
        const blob = await response.blob();
        const file = new File([blob], filename, { type: blob.type });

        // Use Web Share API if available, which allows saving to gallery on mobile
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
                files: [file],
                title: filename,
                text: 'An image generated using the Imagen API.',
            });
            return; // Stop execution if share is successful
        }
    } catch (error) {
        // Log error and fall-through to the download link method
        console.error('Web Share API failed, falling back to direct download.', error);
    }

    // Fallback for desktop or browsers that don't support Web Share API
    const link = document.createElement('a');
    link.href = src;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Function to update the image displayed in the modal
function showImageAtIndex(index: number) {
    if (index < 0 || index >= galleryImages.length) return;
    const image = galleryImages[index];
    fullscreenImage.src = image.src;
    fullscreenImage.alt = image.alt;
    currentImageIndex = index;
}

// Navigation functions
function showNextImage() {
    const newIndex = (currentImageIndex + 1) % galleryImages.length;
    showImageAtIndex(newIndex);
}

function showPreviousImage() {
    const newIndex = (currentImageIndex - 1 + galleryImages.length) % galleryImages.length;
    showImageAtIndex(newIndex);
}

// Function to open image in fullscreen modal
function openFullscreen(index: number) {
    if (index < 0 || index >= galleryImages.length) return;

    showImageAtIndex(index);

    // Show/hide nav arrows based on image count
    if (galleryImages.length > 1) {
        prevButton.classList.remove('hidden');
        nextButton.classList.remove('hidden');
    } else {
        prevButton.classList.add('hidden');
        nextButton.classList.add('hidden');
    }

    fullscreenModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden'; // Prevent scrolling when modal is open
}

// Function to close the modal
function closeFullscreen() {
    fullscreenModal.classList.add('hidden');
    document.body.style.overflow = ''; // Restore scrolling
}

// --- EVENT LISTENERS ---

// Modal closing events
closeModalButton.addEventListener('click', closeFullscreen);
fullscreenModal.addEventListener('click', (event) => {
    // Close if the click is on the background (the modal itself), not the image or nav buttons
    if (event.target === fullscreenModal) {
        closeFullscreen();
    }
});

// Fullscreen navigation events
prevButton.addEventListener('click', (e) => {
    e.stopPropagation(); // Prevent modal from closing
    showPreviousImage();
});

nextButton.addEventListener('click', (e) => {
    e.stopPropagation(); // Prevent modal from closing
    showNextImage();
});

fullscreenModal.addEventListener('wheel', (event) => {
    if (galleryImages.length <= 1) return;
    event.preventDefault(); // Prevent page from scrolling
    if (event.deltaY < 0 || event.deltaX < 0) {
        // Scrolled up or left
        showPreviousImage();
    } else {
        // Scrolled down or right
        showNextImage();
    }
}, { passive: false });

document.addEventListener('keydown', (event) => {
    if (fullscreenModal.classList.contains('hidden')) return; // Exit if modal is not open
    
    if (event.key === "Escape") {
        closeFullscreen();
    }
    
    // Only allow navigation if there's more than one image
    if (galleryImages.length > 1) {
        if (event.key === "ArrowRight") {
            showNextImage();
        } else if (event.key === "ArrowLeft") {
            showPreviousImage();
        }
    }
});


async function generateImages() {
  if (!promptInput.value) {
    alert('Please enter a prompt.');
    return;
  }

  // Show loading state
  generateButton.disabled = true;
  loadingSpinner.classList.remove('hidden');
  imageGallery.textContent = '';
  imageGallery.appendChild(loadingSpinner);
  galleryImages = []; // Reset the gallery


  try {
    const selectedAspectRatio = aspectRatioSelect.value;
    const response = await ai.models.generateImages({
      model: selectedModel,
      prompt: promptInput.value,
      config: {
        numberOfImages: 2,
        aspectRatio: selectedAspectRatio,
        personGeneration: PersonGeneration.ALLOW_ADULT,
        outputMimeType: 'image/jpeg',
        includeRaiReason: true,
      },
    });
    // ===========================================================================================
    // numberOfImages - Valid values are 1-4, except for Imagen 4 Ultra, only 1 is valid.
    // aspectRatio - Default is 1:1, supported values are '1:1', '3:4', '4:3', '16:9', '9:16'
    // personGeneration - Allows more control over the generation of people, faces, and children.
    // outputMimeType -  API default is 'image/png', but 'image/jpeg' is often smaller (as strings)
    // includeRaiReason - Provides information on filtered output. The default is False
    // ===========================================================================================

    // -------------------- PREVIEW THE GENERATED IMAGES -----------------------------------------
    if (response?.generatedImages) {
      response.generatedImages.forEach((generatedImage: GeneratedImage, index: number) => {
        if (generatedImage.image?.imageBytes) {
          const src = `data:image/jpeg;base64,${generatedImage.image.imageBytes}`;
          const altText = `${promptInput.value} - Image ${Number(index) + 1}`;
          
          // Store image data for the modal gallery
          // FIX: The property 'altText' does not exist on the galleryImages type. Changed to 'alt'.
          galleryImages.push({ src, alt: altText });

          // Create container for image and buttons
          const imageContainer = document.createElement('div');
          imageContainer.classList.add('image-container');

          const img = new Image();
          img.src = src;
          img.alt = altText;
          
          const overlay = document.createElement('div');
          overlay.classList.add('image-overlay');
          
          const viewButton = document.createElement('button');
          viewButton.textContent = 'View';
          viewButton.classList.add('overlay-button');
          viewButton.onclick = () => openFullscreen(index);
          
          const downloadButton = document.createElement('button');
          downloadButton.textContent = 'Download';
          downloadButton.classList.add('overlay-button');
          // Sanitize filename
          const filename = `${altText.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.jpg`;
          downloadButton.onclick = () => downloadImage(src, filename);

          overlay.appendChild(viewButton);
          overlay.appendChild(downloadButton);
          
          imageContainer.appendChild(img);
          imageContainer.appendChild(overlay);
          
          imageGallery.appendChild(imageContainer);
        }
      });
    }

    // -------------------- EXAMINE THE METADATA IN THE RESPONSE LOGS -----------------------------
    console.log('Full response:', response);

    if (response?.generatedImages) {
      console.log(`Number of generated images: ${response.generatedImages.length}`);
      response.generatedImages.forEach((generatedImage: GeneratedImage, index: number) => {
        console.log(`--- Image ${Number(index) + 1} ---`);
        if (generatedImage.image?.mimeType) {
          console.log(`MIME Type: ${generatedImage.image.mimeType}`);
        }
        if (generatedImage.raiFilteredReason) {
          console.log(`RAI Filtered Reason: ${generatedImage.raiFilteredReason}`);
        }
        if (generatedImage.safetyAttributes) {
          console.log('Safety Attributes:', generatedImage.safetyAttributes);
        }
      });
    }
  } catch (error) {
    console.error("Error generating images or processing response:", error);
    const errorParagraph = document.createElement('p');
    errorParagraph.textContent = 'Error: Could not load images. Check the console for details.';
    errorParagraph.style.color = 'red';
    imageGallery.appendChild(errorParagraph);
  } finally {
    // Hide loading state
    generateButton.disabled = false;
    // Remove spinner from gallery if it's still a child
    if(loadingSpinner.parentNode === imageGallery) {
        imageGallery.removeChild(loadingSpinner);
    }
  }
}

generateButton.addEventListener('click', generateImages);

// Also allow pressing Enter in the textarea to submit, but Shift+Enter for a new line
promptInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault(); // Prevent new line
        generateImages();
    }
});
