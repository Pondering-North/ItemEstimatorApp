// ==================== State Management ====================
let stream = null;
let capturedItems = [];
let model = null;
const ITEMS_PER_PAGE = 5;
let currentPage = 1;

// ==================== DOM Elements ====================
const webcam = document.getElementById('webcam');
const imageCanvas = document.getElementById('canvas');
const captureBtn = document.getElementById('capture-btn');
const clearBtn = document.getElementById('clear-btn');
const resultsBody = document.getElementById('results-body');
const itemCount = document.getElementById('item-count');
const cameraStatus = document.getElementById('camera-status');
const STORAGE_KEY = 'itemPriceEstimatorData';
const statusIndicator = cameraStatus.querySelector('.status-indicator');
const statusText = cameraStatus.querySelector('.status-text');
// const apiKeyInput = document.getElementById('api-key-input');
// API Key is now handled by the backend server for security
const API_KEY = null;

// ... (Initialization code remains the same)

async function performGrounding(item) {
    try {
        // Prepare the image data (remove header)
        const base64Image = item.image.split(',')[1];

        const prompt = `Identify this item. Assess its condition (wear) as '${item.wear}'. Search for the current market price of this specific item in this condition. Return a JSON object with fields: 'name', 'description', 'price' (number only). Ensure the description mentions the price source if available.`;

        // Call our own backend instead of Google directly
        const response = await fetch('/api/grounding', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        { text: prompt },
                        {
                            inline_data: {
                                mime_type: "image/jpeg",
                                data: base64Image
                            }
                        }
                    ]
                }],
                tools: [{
                    google_search: {}
                }]
            })
        });

        if (!response.ok) {
            const errorBody = await response.text();
            console.error('API Error Details:', errorBody);
            let errorMessage = response.statusText;
            try {
                const errorJson = JSON.parse(errorBody);
                if (errorJson.error && errorJson.error.message) {
                    errorMessage = errorJson.error.message;
                }
            } catch (e) {
                errorMessage = errorBody.substring(0, 100);
            }
            throw new Error(`API Error (${response.status}): ${errorMessage}`);
        }

        const data = await response.json();
        const text = data.candidates[0].content.parts[0].text;

        // Extract JSON from the text (it might be wrapped in markdown code blocks)
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const result = JSON.parse(jsonMatch[0]);

            item.name = result.name || item.name;
            item.description = result.description || item.description;
            item.price = result.price || item.price;
            item.groundingStatus = 'done';
        } else {
            throw new Error('Could not parse JSON from Gemini response');
        }

    } catch (error) {
        console.error('Grounding error:', error);
        item.description = `Error: ${error.message}. Using simulated data.`;
        // Fallback to simulation for price if API fails
        const basePrice = getBasePrice(item.name);
        const wearMultiplier = getWearMultiplier(item.wear);
        item.price = (basePrice * wearMultiplier).toFixed(2);
        item.groundingStatus = 'done';
    }

    updateTable();
    saveToLocalStorage();
}

async function simulateGrounding(item) {
    // Simulate network delay for "Google Search"
    const delay = Math.random() * 2000 + 1500; // 1.5 - 3.5 seconds
    await new Promise(resolve => setTimeout(resolve, delay));

    // Calculate price based on name and wear
    const basePrice = getBasePrice(item.name);
    const wearMultiplier = getWearMultiplier(item.wear);
    const finalPrice = (basePrice * wearMultiplier).toFixed(2);

    // Update item
    item.price = finalPrice;
    item.groundingStatus = 'done';

    // Update UI
    updateTable();
    saveToLocalStorage();
}

function getBasePrice(name) {
    const lowerName = name.toLowerCase();
    // Simple heuristic for base price
    if (lowerName.includes('phone') || lowerName.includes('computer') || lowerName.includes('laptop')) return 500;
    if (lowerName.includes('chair') || lowerName.includes('table') || lowerName.includes('sofa')) return 150;
    if (lowerName.includes('bottle') || lowerName.includes('cup')) return 15;
    return Math.random() * 50 + 10; // Default random price
}

function getWearMultiplier(wear) {
    const multipliers = {
        'New': 1.0,
        'Like New': 0.9,
        'Good': 0.7,
        'Fair': 0.5,
        'Poor': 0.3
    };
    return multipliers[wear] || 0.7;
}

// ==================== UI Updates ====================
function updateTable() {
    // Clear table
    resultsBody.innerHTML = '';
    const paginationContainer = document.getElementById('pagination-controls');
    paginationContainer.innerHTML = '';

    // Check if empty
    if (capturedItems.length === 0) {
        resultsBody.innerHTML = `
            <tr class="empty-state">
                <td colspan="8">
                    <div class="empty-message">
                        <span class="empty-icon">📦</span>
                        <p>No items captured yet</p>
                        <p class="empty-hint">Click "Capture Item" to get started</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    // Pagination Logic
    const reversedItems = [...capturedItems].reverse();
    const totalPages = Math.ceil(reversedItems.length / ITEMS_PER_PAGE);

    // Ensure current page is valid
    if (currentPage > totalPages) {
        currentPage = totalPages > 0 ? totalPages : 1;
    }

    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    const paginatedItems = reversedItems.slice(startIndex, endIndex);

    // Add rows for each item
    paginatedItems.forEach(item => {
        const row = createTableRow(item);
        resultsBody.appendChild(row);
    });

    // Render Pagination Controls
    renderPaginationControls(totalPages);
}

function renderPaginationControls(totalPages) {
    const container = document.getElementById('pagination-controls');
    container.innerHTML = '';

    if (totalPages <= 1) return;

    // Prev Button
    const prevBtn = document.createElement('button');
    prevBtn.className = 'pagination-btn';
    prevBtn.innerHTML = '←';
    prevBtn.disabled = currentPage === 1;
    prevBtn.onclick = () => goToPage(currentPage - 1);
    container.appendChild(prevBtn);

    // Page Numbers
    for (let i = 1; i <= totalPages; i++) {
        const btn = document.createElement('button');
        btn.className = `pagination-btn ${i === currentPage ? 'active' : ''}`;
        btn.textContent = i;
        btn.onclick = () => goToPage(i);
        container.appendChild(btn);
    }

    // Next Button
    const nextBtn = document.createElement('button');
    nextBtn.className = 'pagination-btn';
    nextBtn.innerHTML = '→';
    nextBtn.disabled = currentPage === totalPages;
    nextBtn.onclick = () => goToPage(currentPage + 1);
    container.appendChild(nextBtn);
}

function goToPage(page) {
    currentPage = page;
    updateTable();
}

function createTableRow(item) {
    const row = document.createElement('tr');
    row.id = `row-${item.id}`;
    row.className = 'fade-in';

    const formattedTime = formatTimestamp(item.timestamp);
    const conditions = ['New', 'Like New', 'Good', 'Fair', 'Poor'];

    // Price display logic
    let priceDisplay;
    if (item.groundingStatus === 'searching') {
        priceDisplay = `<span class="grounding-status"><span class="spinner"></span> Grounding...</span>`;
    } else {
        priceDisplay = `<span class="price">$${item.price}</span>`;
    }

    // Wear badge class logic
    const getWearClass = (wear) => wear.toLowerCase().replace(' ', '-');
    const currentWearClass = getWearClass(item.wear);

    row.innerHTML = `
        <td>
            <img src="${item.image}" alt="${item.name}" class="item-image">
        </td>
        <td><strong>#${item.id}</strong></td>
        <td>${item.name}</td>
        <td>
            <div class="wear-select-container">
                <select 
                    class="wear-select ${currentWearClass}" 
                    onchange="updateItemWear(${item.id}, this)"
                    title="Click to edit condition"
                >
                    ${conditions.map(c => `
                        <option value="${c}" ${item.wear === c ? 'selected' : ''}>${c}</option>
                    `).join('')}
                </select>
            </div>
        </td>
        <td class="description-cell" contenteditable="true" onblur="updateItemField(${item.id}, 'description', this.innerText)">${item.description}</td>
        <td contenteditable="true" onblur="updateItemField(${item.id}, 'price', this.innerText)">${priceDisplay}</td>
        <td class="timestamp">${formattedTime}</td>
        <td>
            <button class="action-btn search-btn" onclick="window.open('https://www.google.com/search?q=price+of+${item.wear}+condition+${item.name}', '_blank')" title="Verify on Google">🔍</button>
            <button class="action-btn delete-btn" onclick="deleteItem(${item.id})" title="Delete">🗑️</button>
        </td>
    `;

    return row;
}

function updateItemCount() {
    const count = capturedItems.length;
    itemCount.textContent = `${count} item${count !== 1 ? 's' : ''}`;
}

// ==================== Utility Functions ====================
function formatTimestamp(date) {
    const now = new Date();
    const diff = now - date;

    // Less than 1 minute
    if (diff < 60000) {
        return 'Just now';
    }

    // Less than 1 hour
    if (diff < 3600000) {
        const minutes = Math.floor(diff / 60000);
        return `${minutes} min${minutes !== 1 ? 's' : ''} ago`;
    }

    // Today
    if (date.toDateString() === now.toDateString()) {
        return date.toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });
    }

    // Other days
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });
}

function flashCamera() {
    // Create flash effect
    const flash = document.createElement('div');
    flash.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: white;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.3s ease;
    `;

    const cameraContainer = document.querySelector('.camera-container');
    cameraContainer.appendChild(flash);

    // Trigger flash animation
    setTimeout(() => {
        flash.style.opacity = '0.8';
        setTimeout(() => {
            flash.style.opacity = '0';
            setTimeout(() => flash.remove(), 300);
        }, 100);
    }, 10);
}

// ==================== Item Management ====================
function deleteItem(itemId) {
    capturedItems = capturedItems.filter(item => item.id !== itemId);
    updateTable();
    updateItemCount();
    saveToLocalStorage();
}

function clearAllItems() {
    if (capturedItems.length === 0) {
        return;
    }

    const confirmed = confirm(`Are you sure you want to delete all ${capturedItems.length} item${capturedItems.length !== 1 ? 's' : ''}?`);

    if (confirmed) {
        capturedItems = [];
        updateTable();
        updateItemCount();
        saveToLocalStorage();
    }
}

// ==================== Event Listeners ====================
captureBtn.addEventListener('click', captureImage);
clearBtn.addEventListener('click', clearAllItems);


// Keyboard shortcuts
// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Check if user is typing in an input or contenteditable element
    const isEditing = document.activeElement.isContentEditable ||
        document.activeElement.tagName === 'INPUT' ||
        document.activeElement.tagName === 'TEXTAREA';

    // Space or Enter to capture (only if not editing)
    if ((e.code === 'Space' || e.code === 'Enter') && !captureBtn.disabled && !isEditing) {
        e.preventDefault();
        captureImage();
    }
});

// ==================== Cleanup ====================
window.addEventListener('beforeunload', () => {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
});

// ==================== Camera Initialization ====================
async function initializeCamera() {
    try {
        statusIndicator.className = 'status-indicator loading';
        statusText.textContent = 'Initializing camera...';

        // Request camera access
        stream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: 'environment',
                width: { ideal: 1280 },
                height: { ideal: 720 }
            }
        });

        webcam.srcObject = stream;

        // Wait for video to be ready
        await new Promise((resolve) => {
            webcam.onloadedmetadata = () => {
                resolve();
            };
        });

        // Update status to ready
        statusIndicator.className = 'status-indicator ready';
        statusText.textContent = 'Camera ready';
        captureBtn.disabled = false;

        console.log('Camera initialized successfully');
    } catch (error) {
        console.error('Camera initialization error:', error);
        statusIndicator.className = 'status-indicator error';

        if (error.name === 'NotAllowedError') {
            statusText.textContent = 'Camera access denied. Please allow camera permissions.';
        } else if (error.name === 'NotFoundError') {
            statusText.textContent = 'No camera found on this device.';
        } else if (error.name === 'NotReadableError') {
            statusText.textContent = 'Camera is already in use by another application.';
        } else {
            statusText.textContent = `Camera error: ${error.message}`;
        }

        captureBtn.disabled = true;
    }
}

// ==================== Image Capture ====================
async function captureImage() {
    if (!stream) {
        alert('Camera not initialized');
        return;
    }

    // Disable button during capture
    captureBtn.disabled = true;
    flashCamera();

    // Set canvas size to match video
    canvas.width = webcam.videoWidth;
    canvas.height = webcam.videoHeight;

    // Draw current frame to canvas
    const ctx = canvas.getContext('2d');
    ctx.drawImage(webcam, 0, 0, canvas.width, canvas.height);

    // Get image data
    const imageData = canvas.toDataURL('image/jpeg', 0.9);

    // Get dominant color
    const dominantColor = getDominantColor(canvas);

    // Create new item
    const newItem = {
        id: getNextItemId(),
        image: imageData,
        name: 'Analyzing...',
        wear: 'Good',
        description: 'Analyzing item...',
        price: null,
        timestamp: new Date(),
        color: dominantColor,
        groundingStatus: 'searching'
    };

    // Add to array
    capturedItems.push(newItem);

    // Update UI
    updateTable();
    updateItemCount();
    saveToLocalStorage();

    // Re-enable button
    captureBtn.disabled = false;

    // Analyze image with MobileNet
    try {
        if (!model) {
            console.log('Loading MobileNet model...');
            model = await mobilenet.load();
            console.log('MobileNet model loaded');
        }

        const predictions = await model.classify(webcam);
        console.log('Predictions:', predictions);

        if (predictions && predictions.length > 0) {
            newItem.name = predictions[0].className;
        } else {
            newItem.name = 'Unknown Item';
        }

        // Update table with name
        updateTable();
        saveToLocalStorage();

        // Perform grounding to get price
        await performGrounding(newItem);

    } catch (error) {
        console.error('Error analyzing image:', error);
        newItem.name = 'Unknown Item';
        newItem.description = 'Error analyzing image';
        newItem.groundingStatus = 'done';
        updateTable();
        saveToLocalStorage();
    }
}

function getNextItemId() {
    if (capturedItems.length === 0) {
        return 1;
    }

    // Find the highest ID
    const maxId = Math.max(...capturedItems.map(item => item.id));
    return maxId + 1;
}

// ==================== Initialize App ====================
loadFromLocalStorage();
initializeCamera();

// ==================== Item Updates ====================
function updateItemField(id, field, value) {
    const item = capturedItems.find(i => i.id === id);
    if (!item) return;

    if (field === 'price') {
        // Remove currency symbol and whitespace
        let cleanValue = value.replace(/[^0-9.]/g, '');
        // If empty or invalid, keep original or handle gracefully
        if (!cleanValue && value.trim() !== '') {
            // If they typed garbage, maybe revert? For now let's just save what we can parse or 0
            // But if they cleared it, maybe we leave it?
            // Let's just trust the cleanValue if it has something, else ignore if it's not a valid number update
        }
        if (cleanValue) {
            item.price = cleanValue;
        }
    } else {
        item[field] = value;
    }

    saveToLocalStorage();
    console.log(`Updated item ${id} ${field}`);
}

function updateItemWear(id, selectElement) {
    const newWear = selectElement.value;
    const item = capturedItems.find(i => i.id === id);
    if (!item) return;

    // Update item data
    item.wear = newWear;

    // Set status to searching to show spinner
    item.groundingStatus = 'searching';
    item.price = null; // Clear old price

    // Update UI immediately
    updateTable();
    saveToLocalStorage();

    console.log(`Updated item ${id} wear to ${newWear}. Re-grounding...`);

    // Trigger re-grounding
    performGrounding(item);
}

// ==================== Local Storage ====================
function saveToLocalStorage() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(capturedItems));
}

function loadFromLocalStorage() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
        capturedItems = JSON.parse(data);

        // Convert timestamp strings back to Date objects
        capturedItems.forEach(item => {
            item.timestamp = new Date(item.timestamp);
        });

        updateTable();
        updateItemCount();
    }
}

// ==================== Color Detection ====================
function getDominantColor(canvas) {
    const ctx = canvas.getContext('2d');
    // Sample the center 50% of the image to avoid background noise
    const width = canvas.width;
    const height = canvas.height;
    const startX = Math.floor(width * 0.25);
    const startY = Math.floor(height * 0.25);
    const sampleWidth = Math.floor(width * 0.5);
    const sampleHeight = Math.floor(height * 0.5);

    const imageData = ctx.getImageData(startX, startY, sampleWidth, sampleHeight);
    const data = imageData.data;

    const colorCounts = {};
    let maxCount = 0;
    let dominantColor = '';

    // Check every 10th pixel to save performance and get a distribution
    for (let i = 0; i < data.length; i += 40) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        const colorName = getColorNameFromHSL(r, g, b);

        // Skip 'Gray' or 'Black' or 'White' if we want to prioritize colorful objects, 
        // but for now let's just count everything.
        // We can give less weight to grayscale if we want.

        colorCounts[colorName] = (colorCounts[colorName] || 0) + 1;

        if (colorCounts[colorName] > maxCount) {
            maxCount = colorCounts[colorName];
            dominantColor = colorName;
        }
    }

    return dominantColor || 'Gray';
}

function getColorNameFromHSL(r, g, b) {
    // Convert RGB to HSL
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
        h = s = 0; // achromatic
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }

    // Convert to degrees
    h = Math.round(h * 360);
    s = Math.round(s * 100);
    l = Math.round(l * 100);

    // Color Logic
    // Adjust thresholds to be less sensitive to gray
    if (l < 15) return 'Black';
    if (l > 90) return 'White';
    if (s < 10) return 'Gray'; // Only very low saturation is gray

    // Hues
    if (h >= 0 && h < 15) return 'Red';
    if (h >= 15 && h < 45) return 'Orange';
    if (h >= 45 && h < 70) return 'Yellow';
    if (h >= 70 && h < 150) return 'Green';
    if (h >= 150 && h < 190) return 'Cyan';
    if (h >= 190 && h < 260) return 'Blue';
    if (h >= 260 && h < 300) return 'Purple';
    if (h >= 300 && h < 340) return 'Pink';
    if (h >= 340 && h <= 360) return 'Red';

    return 'Gray';
}
