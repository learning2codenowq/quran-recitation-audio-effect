class AudioProcessor {
    constructor() {
        this.audioContext = null;
        this.microphone = null;
        this.convolverNode = null;
        this.dryGain = null;
        this.wetGain = null;
        this.outputGain = null;
        this.highPassFilter = null;
        this.isProcessing = false;
        this.reverbEnabled = true;
        this.isRecording = false;
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.recordDestination = null;
    }

    async initialize() {
        try {
            // Create audio context with minimal latency settings
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)({
                latencyHint: 'interactive',
                sampleRate: 48000
            });

            // Request microphone access with light noise suppression
            const stream = await navigator.mediaDevices.getUserMedia({ 
                audio: {
                    echoCancellation: false,
                    noiseSuppression: true, // Only noise suppression, keeps voice natural
                    autoGainControl: false
                } 
            });

            // Create microphone source
            this.microphone = this.audioContext.createMediaStreamSource(stream);

            // Create gain nodes
            this.dryGain = this.audioContext.createGain();
            this.dryGain.gain.value = 0.8; // 80% dry (original voice)

            this.wetGain = this.audioContext.createGain();
            this.wetGain.gain.value = 0.2; // 20% wet (reverb)

            this.outputGain = this.audioContext.createGain();
            this.outputGain.gain.value = 1.0;

            // Create filters for noise reduction (very gentle)
            this.highPassFilter = this.audioContext.createBiquadFilter();
            this.highPassFilter.type = 'highpass';
            this.highPassFilter.frequency.value = 100; // Remove only deep rumble
            this.highPassFilter.Q.value = 0.5;

            // Create convolver for reverb effect
            this.convolverNode = this.audioContext.createConvolver();
            await this.createReverbImpulse();

            // Connect the audio nodes with reverb by default
            this.connectAudioNodes();

            this.isProcessing = true;
            return { success: true };

        } catch (error) {
            console.error('Error initializing audio:', error);
            return { 
                success: false, 
                error: error.message 
            };
        }
    }

    async createReverbImpulse() {
        // Create impulse response for reverb (simulates masjid acoustics)
        const sampleRate = this.audioContext.sampleRate;
        const length = sampleRate * 2; // Reduced to 2 seconds for less latency
        const impulse = this.audioContext.createBuffer(2, length, sampleRate);
        
        const leftChannel = impulse.getChannelData(0);
        const rightChannel = impulse.getChannelData(1);

        // Generate reverb impulse response
        for (let i = 0; i < length; i++) {
            // Exponential decay for natural reverb tail
            const decay = Math.exp(-i / (sampleRate * 0.6));
            
            // Random noise with decay for reverb effect
            leftChannel[i] = (Math.random() * 2 - 1) * decay;
            rightChannel[i] = (Math.random() * 2 - 1) * decay;
        }

        this.convolverNode.buffer = impulse;
    }

    connectAudioNodes() {
        // Disconnect everything first
        try {
            this.microphone.disconnect();
            this.highPassFilter.disconnect();
            this.dryGain.disconnect();
            this.wetGain.disconnect();
            this.convolverNode.disconnect();
            this.outputGain.disconnect();
        } catch (e) {
            // Ignore errors on first connection
        }

        if (this.reverbEnabled) {
            // Light filtering only
            // Microphone -> HighPass (removes rumble only)
            this.microphone.connect(this.highPassFilter);
            
            // Dry path: HighPass -> dryGain -> outputGain
            this.highPassFilter.connect(this.dryGain);
            this.dryGain.connect(this.outputGain);
            
            // Wet path: HighPass -> Convolver -> wetGain -> outputGain
            this.highPassFilter.connect(this.convolverNode);
            this.convolverNode.connect(this.wetGain);
            this.wetGain.connect(this.outputGain);
            
            // Output to speakers
            this.outputGain.connect(this.audioContext.destination);
        } else {
            // Without reverb, minimal processing
            // Microphone -> HighPass -> outputGain
            this.microphone.connect(this.highPassFilter);
            this.highPassFilter.connect(this.outputGain);
            this.outputGain.connect(this.audioContext.destination);
        }
    }

    toggleReverb() {
        this.reverbEnabled = !this.reverbEnabled;
        this.connectAudioNodes();
        return this.reverbEnabled;
    }

    startRecording() {
        if (!this.audioContext || !this.outputGain) {
            return { success: false, error: 'Audio not initialized' };
        }

        try {
            // Create a destination for recording (captures the processed audio with reverb)
            this.recordDestination = this.audioContext.createMediaStreamDestination();
            
            // Connect output to recording destination
            this.outputGain.connect(this.recordDestination);
            
            // Create media recorder
            this.mediaRecorder = new MediaRecorder(this.recordDestination.stream, {
                mimeType: 'audio/webm;codecs=opus'
            });
            
            this.recordedChunks = [];
            
            // Handle data available event
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    this.recordedChunks.push(event.data);
                }
            };
            
            // Start recording
            this.mediaRecorder.start();
            this.isRecording = true;
            
            return { success: true };
        } catch (error) {
            console.error('Error starting recording:', error);
            return { success: false, error: error.message };
        }
    }

    stopRecording() {
        return new Promise((resolve) => {
            if (!this.mediaRecorder || !this.isRecording) {
                resolve({ success: false, error: 'No active recording' });
                return;
            }

            this.mediaRecorder.onstop = () => {
                // Create blob from recorded chunks
                const blob = new Blob(this.recordedChunks, { type: 'audio/webm' });
                const url = URL.createObjectURL(blob);
                
                this.isRecording = false;
                
                // Disconnect recording destination
                if (this.recordDestination) {
                    this.outputGain.disconnect(this.recordDestination);
                }
                
                resolve({ success: true, url: url, blob: blob });
            };

            this.mediaRecorder.stop();
        });
    }

    getRecordingStatus() {
        return this.isRecording;
    }

    stop() {
        if (this.microphone) {
            // Disconnect all nodes
            this.microphone.disconnect();
            
            // Stop all tracks in the stream
            const stream = this.microphone.mediaStream;
            stream.getTracks().forEach(track => track.stop());
        }

        if (this.highPassFilter) {
            this.highPassFilter.disconnect();
        }

        if (this.convolverNode) {
            this.convolverNode.disconnect();
        }

        if (this.dryGain) {
            this.dryGain.disconnect();
        }

        if (this.wetGain) {
            this.wetGain.disconnect();
        }

        if (this.outputGain) {
            this.outputGain.disconnect();
        }

        if (this.recordDestination) {
            this.recordDestination = null;
        }

        if (this.audioContext) {
            this.audioContext.close();
        }

        this.isProcessing = false;
        this.isRecording = false;
    }

    getStatus() {
        return {
            isProcessing: this.isProcessing,
            contextState: this.audioContext ? this.audioContext.state : 'not initialized'
        };
    }
}