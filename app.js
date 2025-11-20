// Get DOM elements
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const toggleEffectBtn = document.getElementById('toggleEffectBtn');
const effectStatus = document.getElementById('effectStatus');
const recordBtn = document.getElementById('recordBtn');
const stopRecordBtn = document.getElementById('stopRecordBtn');
const downloadBtn = document.getElementById('downloadBtn');
const status = document.getElementById('status');
const recordingIndicator = document.getElementById('recording-indicator');
const countdown = document.getElementById('countdown');
const countdownNumber = document.getElementById('countdownNumber');

// Create audio processor instance
let audioProcessor = null;
let recordingURL = null;

// Start button click handler
startBtn.addEventListener('click', async () => {
    // Disable start button
    startBtn.disabled = true;
    status.textContent = 'Initializing audio...';

    // Create new audio processor
    audioProcessor = new AudioProcessor();

    // Initialize audio
    const result = await audioProcessor.initialize();

    if (result.success) {
        // Success - update UI
        status.textContent = 'Reciting... Speak into your microphone';
        recordingIndicator.classList.remove('hidden');
        stopBtn.disabled = false;
        toggleEffectBtn.disabled = false;
        startBtn.style.display = 'none';
    } else {
        // Error - show message and re-enable start button
        status.textContent = `Error: ${result.error}. Please allow microphone access and try again.`;
        startBtn.disabled = false;
        
        // Show alert with more details
        alert('Microphone access is required. Please allow microphone permissions in your browser settings and try again.');
    }
});

// Stop button click handler
stopBtn.addEventListener('click', () => {
    if (audioProcessor) {
        // Stop audio processing
        audioProcessor.stop();
        audioProcessor = null;
    }

    // Update UI
    status.textContent = 'Stopped. Click "Start Reciting" to begin again.';
    recordingIndicator.classList.add('hidden');
    stopBtn.disabled = true;
    toggleEffectBtn.disabled = true;
    startBtn.disabled = false;
    startBtn.style.display = 'flex';
});

// Toggle effect button click handler
toggleEffectBtn.addEventListener('click', () => {
    if (audioProcessor) {
        const isEnabled = audioProcessor.toggleReverb();
        effectStatus.textContent = isEnabled ? 'Reverb: ON' : 'Reverb: OFF';
        toggleEffectBtn.classList.toggle('off', !isEnabled);
    }
});

// Record button click handler
recordBtn.addEventListener('click', async () => {
    // Disable record button
    recordBtn.disabled = true;
    
    // Initialize audio if not already
    if (!audioProcessor) {
        audioProcessor = new AudioProcessor();
        const result = await audioProcessor.initialize();
        
        if (!result.success) {
            alert('Microphone access is required. Please allow microphone permissions and try again.');
            recordBtn.disabled = false;
            return;
        }
    }
    
    // Show countdown
    countdown.classList.remove('hidden');
    
    // Countdown from 3
    for (let i = 3; i > 0; i--) {
        countdownNumber.textContent = i;
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    // Hide countdown
    countdown.classList.add('hidden');
    
    // Start recording
    const recordResult = audioProcessor.startRecording();
    
    if (recordResult.success) {
        status.textContent = '🔴 Recording... Speak into your microphone';
        recordingIndicator.classList.remove('hidden');
        stopRecordBtn.disabled = false;
        stopBtn.disabled = true;
        startBtn.style.display = 'none';
        toggleEffectBtn.disabled = false;
    } else {
        alert('Failed to start recording: ' + recordResult.error);
        recordBtn.disabled = false;
    }
});

// Stop recording button click handler
stopRecordBtn.addEventListener('click', async () => {
    if (audioProcessor) {
        const result = await audioProcessor.stopRecording();
        
        if (result.success) {
            recordingURL = result.url;
            
            // Update UI
            status.textContent = 'Recording saved! Click "Download Recording" to save the file.';
            recordingIndicator.classList.add('hidden');
            stopRecordBtn.disabled = true;
            downloadBtn.disabled = false;
            recordBtn.disabled = false;
        } else {
            alert('Failed to stop recording: ' + result.error);
        }
    }
});

// Download button click handler
downloadBtn.addEventListener('click', () => {
    if (recordingURL) {
        // Create download link
        const a = document.createElement('a');
        a.href = recordingURL;
        a.download = `quran-recitation-${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        status.textContent = 'Download started! You can record again or close the page.';
    }
});

// Handle page unload - cleanup audio
window.addEventListener('beforeunload', () => {
    if (audioProcessor) {
        audioProcessor.stop();
    }
    
    // Revoke object URL to free memory
    if (recordingURL) {
        URL.revokeObjectURL(recordingURL);
    }
});

// Log app initialization
console.log('Quran Recitation App initialized');