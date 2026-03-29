/* ========================================
   NEXUS AI - Application Logic
   Face Recognition + Voice Assistant
   ======================================== */

// ==========================================
// CONFIGURATION
// ==========================================
const CONFIG = {
    MODEL_URL: 'https://justadudewhohacks.github.io/face-api.js/models',
    FACE_MATCH_THRESHOLD: 0.55,
    DETECTION_INTERVAL: 500,
    GREETING_COOLDOWN: 30000, // 30s between greetings for same person
};

// ==========================================
// JOKES, QUOTES, & FACTS
// ==========================================
const JOKES = [
    "Why do programmers prefer dark mode? Because light attracts bugs! 🐛",
    "Why was the computer cold? It left its Windows open! 🪟",
    "What's a computer's favorite snack? Microchips! 🍟",
    "Why did the developer go broke? Because he used up all his cache! 💸",
    "How do trees access the internet? They log in! 🌳",
    "What do you call a computer that sings? A-Dell! 🎤",
    "Why did the computer go to the doctor? It had a virus! 🤒",
    "What's the best thing about Switzerland? I don't know, but the flag is a big plus! 🇨🇭",
    "I told my computer I needed a break. Now it won't stop sending me Kit Kat ads! 🍫",
    "Why do Java developers wear glasses? Because they can't C#! 👓",
];

const QUOTES = [
    "The only way to do great work is to love what you do. — Steve Jobs",
    "Innovation distinguishes between a leader and a follower. — Steve Jobs",
    "Stay hungry, stay foolish. — Steve Jobs",
    "The future belongs to those who believe in the beauty of their dreams. — Eleanor Roosevelt",
    "It does not matter how slowly you go as long as you do not stop. — Confucius",
    "Success is not final, failure is not fatal: it is the courage to continue that counts. — Winston Churchill",
    "The best time to plant a tree was 20 years ago. The second best time is now. — Chinese Proverb",
    "Your limitation—it's only your imagination. ✨",
    "Push yourself, because no one else is going to do it for you. 💪",
    "Great things never come from comfort zones. 🚀",
    "Dream it. Wish it. Do it. 🎯",
    "The harder you work for something, the greater you'll feel when you achieve it. 🏆",
];

const FACTS = [
    "A group of flamingos is called a flamboyance! 🦩",
    "Honey never spoils. Archaeologists found 3000 year old honey in Egyptian tombs that was still edible! 🍯",
    "Octopuses have three hearts and blue blood! 🐙",
    "Bananas are berries, but strawberries aren't! 🍌",
    "The shortest war in history lasted 38 to 45 minutes, between Britain and Zanzibar. ⚔️",
    "A day on Venus is longer than a year on Venus! 🌍",
    "The human brain uses about 20% of the body's total energy! 🧠",
    "There are more possible iterations of a chess game than atoms in the known universe! ♟️",
];

// ==========================================
// BACKGROUND PARTICLES
// ==========================================
function createParticles() {
    const container = document.getElementById('particles');
    const colors = ['#a855f7', '#06b6d4', '#ec4899', '#10b981'];
    for (let i = 0; i < 30; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        const size = Math.random() * 4 + 2;
        p.style.width = size + 'px';
        p.style.height = size + 'px';
        p.style.left = Math.random() * 100 + '%';
        p.style.background = colors[Math.floor(Math.random() * colors.length)];
        p.style.animationDuration = (Math.random() * 20 + 15) + 's';
        p.style.animationDelay = (Math.random() * 15) + 's';
        container.appendChild(p);
    }
}

// ==========================================
// FACE MANAGER CLASS
// ==========================================
class FaceManager {
    constructor() {
        this.registeredFaces = [];
        this.isModelLoaded = false;
        this.loadFromStorage();
    }

    async init() {
        try {
            await faceapi.nets.tinyFaceDetector.loadFromUri(CONFIG.MODEL_URL);
            await faceapi.nets.faceLandmark68Net.loadFromUri(CONFIG.MODEL_URL);
            await faceapi.nets.faceRecognitionNet.loadFromUri(CONFIG.MODEL_URL);
            this.isModelLoaded = true;
            console.log('✅ Face-api models loaded');
            return true;
        } catch (err) {
            console.error('❌ Failed to load face models:', err);
            return false;
        }
    }

    async detectFaces(video) {
        if (!this.isModelLoaded) return [];
        try {
            const detections = await faceapi
                .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
                .withFaceLandmarks()
                .withFaceDescriptors();
            return detections;
        } catch (err) {
            return [];
        }
    }

    matchFace(descriptor) {
        if (this.registeredFaces.length === 0) return null;
        try {
            const labeledDescriptors = this.registeredFaces.map(f =>
                new faceapi.LabeledFaceDescriptors(f.name, [new Float32Array(f.descriptor)])
            );
            const matcher = new faceapi.FaceMatcher(labeledDescriptors, CONFIG.FACE_MATCH_THRESHOLD);
            const result = matcher.findBestMatch(descriptor);
            return result.label !== 'unknown' ? result : null;
        } catch (err) {
            return null;
        }
    }

    registerFace(name, descriptor) {
        // Check if name already exists → update
        const existing = this.registeredFaces.findIndex(f => f.name.toLowerCase() === name.toLowerCase());
        if (existing !== -1) {
            this.registeredFaces[existing].descriptor = Array.from(descriptor);
        } else {
            this.registeredFaces.push({ name, descriptor: Array.from(descriptor) });
        }
        this.saveToStorage();
    }

    clearAll() {
        this.registeredFaces = [];
        localStorage.removeItem('nexus_faces');
    }

    saveToStorage() {
        localStorage.setItem('nexus_faces', JSON.stringify(this.registeredFaces));
    }

    loadFromStorage() {
        try {
            const data = localStorage.getItem('nexus_faces');
            if (data) this.registeredFaces = JSON.parse(data);
        } catch {
            this.registeredFaces = [];
        }
    }
}

// ==========================================
// VOICE ASSISTANT CLASS
// ==========================================
class VoiceAssistant {
    constructor() {
        this.synth = window.speechSynthesis;
        this.recognition = null;
        this.isListening = false;
        this.onResult = null;
        this.onStatusChange = null;
        this.isSpeaking = false;
        this.initRecognition();
    }

    initRecognition() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            console.warn('⚠️ Speech Recognition not supported');
            return;
        }
        this.recognition = new SpeechRecognition();
        this.recognition.lang = 'en-US';
        this.recognition.interimResults = false;
        this.recognition.maxAlternatives = 1;
        this.recognition.continuous = false;

        this.recognition.onresult = (event) => {
            const text = event.results[0][0].transcript;
            console.log('🎤 Heard:', text);
            if (this.onResult) this.onResult(text);
        };

        this.recognition.onend = () => {
            this.isListening = false;
            if (this.onStatusChange) this.onStatusChange(false);
        };

        this.recognition.onerror = (event) => {
            console.warn('Speech error:', event.error);
            this.isListening = false;
            if (this.onStatusChange) this.onStatusChange(false);
        };
    }

    startListening() {
        if (!this.recognition) return false;
        if (this.isSpeaking) {
            this.synth.cancel();
            this.isSpeaking = false;
        }
        try {
            this.recognition.start();
            this.isListening = true;
            if (this.onStatusChange) this.onStatusChange(true);
            return true;
        } catch (err) {
            console.warn('Could not start recognition:', err);
            return false;
        }
    }

    stopListening() {
        if (!this.recognition) return;
        try {
            this.recognition.stop();
        } catch {}
        this.isListening = false;
        if (this.onStatusChange) this.onStatusChange(false);
    }

    speak(text) {
        return new Promise((resolve) => {
            this.synth.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = 1;
            utterance.pitch = 1;
            utterance.volume = 1;

            // Prefer a nice voice
            const voices = this.synth.getVoices();
            const preferred = voices.find(v =>
                v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Zira')
            ) || voices.find(v => v.lang.startsWith('en')) || voices[0];
            if (preferred) utterance.voice = preferred;

            utterance.onstart = () => { this.isSpeaking = true; };
            utterance.onend = () => { this.isSpeaking = false; resolve(); };
            utterance.onerror = () => { this.isSpeaking = false; resolve(); };

            this.synth.speak(utterance);
        });
    }

    get isSupported() {
        return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    }
}

// ==========================================
// COMMAND PROCESSOR
// ==========================================
class CommandProcessor {
    constructor(currentUser) {
        this.currentUser = currentUser;
    }

    process(text) {
        const lower = text.toLowerCase().trim();

        // Greetings
        if (/^(hi|hello|hey|howdy|good\s*(morning|afternoon|evening))/.test(lower)) {
            const name = this.currentUser || 'there';
            const greetings = [
                `Hello ${name}! How can I help you today?`,
                `Hey ${name}! What's up?`,
                `Hi ${name}! Great to see you! What can I do for you?`,
            ];
            return this.randomPick(greetings);
        }

        // Time
        if (lower.includes('time') && (lower.includes('what') || lower.includes('tell'))) {
            const now = new Date();
            const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
            return `It's currently ${time}. ⏰`;
        }

        // Date
        if (lower.includes('date') || lower.includes('what day') || lower.includes('today')) {
            const now = new Date();
            const date = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
            return `Today is ${date}. 📅`;
        }

        // Joke
        if (lower.includes('joke') || lower.includes('funny') || lower.includes('laugh')) {
            return this.randomPick(JOKES);
        }

        // Quote / Motivation
        if (lower.includes('quote') || lower.includes('motivat') || lower.includes('inspir')) {
            return this.randomPick(QUOTES);
        }

        // Fact
        if (lower.includes('fact') || lower.includes('trivia') || lower.includes('did you know')) {
            return this.randomPick(FACTS);
        }

        // Who am I
        if (lower.includes('who am i') || lower.includes('my name') || lower.includes('who is this')) {
            if (this.currentUser) {
                return `You are ${this.currentUser}! I recognized your face. 😊`;
            } else {
                return "I don't recognize you yet. Try registering your face first!";
            }
        }

        // Calculator
        if (lower.includes('calculate') || lower.includes('what is') || lower.includes('math')) {
            const mathExpr = text.replace(/^.*?(calculate|what is|what's|math)\s*/i, '').trim();
            try {
                // Safe math evaluation (only numbers and operators)
                const sanitized = mathExpr.replace(/[^0-9+\-*/().%\s]/g, '');
                if (sanitized.length > 0) {
                    const result = Function('"use strict"; return (' + sanitized + ')')();
                    return `${mathExpr} equals ${result} 🔢`;
                }
            } catch {}
            return "Sorry, I couldn't calculate that. Try something like: calculate 15 times 4.";
        }

        // Search
        if (lower.startsWith('search') || lower.startsWith('google') || lower.startsWith('look up')) {
            const query = text.replace(/^(search|google|look up)\s*(for)?\s*/i, '').trim();
            if (query) {
                window.open(`https://www.google.com/search?q=${encodeURIComponent(query)}`, '_blank');
                return `Searching Google for "${query}"... 🔍`;
            }
            return "What would you like me to search for?";
        }

        // Open website
        if (lower.startsWith('open ')) {
            const site = text.replace(/^open\s*/i, '').trim().toLowerCase();
            const sites = {
                'youtube': 'https://www.youtube.com',
                'google': 'https://www.google.com',
                'github': 'https://www.github.com',
                'twitter': 'https://www.twitter.com',
                'x': 'https://www.x.com',
                'facebook': 'https://www.facebook.com',
                'instagram': 'https://www.instagram.com',
                'reddit': 'https://www.reddit.com',
                'linkedin': 'https://www.linkedin.com',
                'wikipedia': 'https://www.wikipedia.org',
                'chatgpt': 'https://chat.openai.com',
                'gmail': 'https://mail.google.com',
            };
            const url = sites[site] || `https://www.${site}.com`;
            window.open(url, '_blank');
            return `Opening ${site}... 🌐`;
        }

        // Weather (fun response without API)
        if (lower.includes('weather')) {
            const responses = [
                "I can't check the real weather yet, but I hope it's beautiful outside! ☀️",
                "I'd love to check the weather, but I don't have an internet brain yet! Try asking Google. 😄",
                "Weather check: 100% chance of you having a great day! 🌤️",
            ];
            return this.randomPick(responses);
        }

        // How are you
        if (lower.includes('how are you') || lower.includes("how's it going") || lower.includes('how do you do')) {
            const responses = [
                "I'm running at peak performance! Thanks for asking! 🚀",
                "I'm great! My circuits are buzzing with excitement! ⚡",
                "Better now that you're here! 😊",
            ];
            return this.randomPick(responses);
        }

        // Thank you
        if (lower.includes('thank') || lower.includes('thanks')) {
            const responses = [
                "You're welcome! Happy to help! 😊",
                "Anytime! That's what I'm here for! ✨",
                "My pleasure! Let me know if you need anything else! 🎉",
            ];
            return this.randomPick(responses);
        }

        // Help
        if (lower.includes('help') || lower.includes('what can you do') || lower.includes('commands')) {
            return `Here's what I can do:\n• "What time is it?" — Tell the time\n• "What's the date?" — Tell today's date\n• "Tell me a joke" — Tell a joke\n• "Give me a quote" — Motivational quote\n• "Tell me a fact" — Fun fact\n• "Who am I?" — Your identity\n• "Calculate 5+3" — Math\n• "Search for cats" — Google search\n• "Open YouTube" — Open websites\n• "How are you?" — Chat with me!`;
        }

        // Goodbye
        if (lower.includes('bye') || lower.includes('goodbye') || lower.includes('see you')) {
            const name = this.currentUser || 'friend';
            return `Goodbye ${name}! See you soon! 👋`;
        }

        // Fallback
        const fallbacks = [
            "Interesting! I'm still learning new commands. Say 'help' to see what I can do! 🤔",
            "I'm not sure about that yet. Try saying 'help' for a list of things I can do! 💡",
            "Hmm, I didn't quite get that. Could you try a different command? 🧐",
        ];
        return this.randomPick(fallbacks);
    }

    randomPick(arr) {
        return arr[Math.floor(Math.random() * arr.length)];
    }
}

// ==========================================
// MAIN APP CLASS
// ==========================================
class NexusApp {
    constructor() {
        this.faceManager = new FaceManager();
        this.voiceAssistant = new VoiceAssistant();
        this.commandProcessor = new CommandProcessor(null);
        this.video = document.getElementById('video');
        this.overlay = document.getElementById('overlay');
        this.chatLog = document.getElementById('chatLog');

        // State
        this.currentUser = null;
        this.lastGreeted = {};
        this.detectionLoop = null;
        this.capturedDescriptor = null;

        // DOM Refs
        this.cameraLoading = document.getElementById('cameraLoading');
        this.cameraStatus = document.getElementById('cameraStatus');
        this.faceStatusChip = document.getElementById('faceStatus');
        this.voiceStatusChip = document.getElementById('voiceStatus');
        this.faceCountBadge = document.getElementById('faceCount');
        this.recognizedBadge = document.getElementById('recognizedName');
        this.registeredCountEl = document.getElementById('registeredCount');
        this.micBtn = document.getElementById('micBtn');
        this.voiceVisualizer = document.getElementById('voiceVisualizer');
        this.voiceStatusText = document.getElementById('voiceStatusText');

        // Modal
        this.registerModal = document.getElementById('registerModal');
        this.captureCanvas = document.getElementById('captureCanvas');
        this.captureHint = document.getElementById('captureHint');
        this.nameInput = document.getElementById('nameInput');
        this.saveBtn = document.getElementById('saveBtn');

        this.init();
    }

    async init() {
        createParticles();
        this.bindEvents();
        this.updateRegisteredCount();

        // Start camera
        await this.startCamera();

        // Load face models
        const modelsLoaded = await this.faceManager.init();
        if (modelsLoaded) {
            this.setStatus('faceStatus', 'active');
            this.startDetection();
        } else {
            this.setStatus('faceStatus', 'error');
            this.addMessage('ai', "⚠️ Could not load face recognition models. Make sure you're connected to the internet.");
        }

        // Voice setup
        if (this.voiceAssistant.isSupported) {
            this.setStatus('voiceStatus', 'active');
        } else {
            this.setStatus('voiceStatus', 'error');
            this.addMessage('ai', "⚠️ Voice recognition is not supported in your browser. Please use Chrome or Edge.");
        }

        // Voice callbacks
        this.voiceAssistant.onResult = (text) => this.handleVoiceInput(text);
        this.voiceAssistant.onStatusChange = (listening) => this.updateMicUI(listening);

        // Preload voices
        if (window.speechSynthesis) {
            window.speechSynthesis.getVoices();
            window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
        }
    }

    bindEvents() {
        // Mic button
        this.micBtn.addEventListener('click', () => this.toggleMic());

        // Register face
        document.getElementById('registerBtn').addEventListener('click', () => this.openRegisterModal());
        document.getElementById('captureBtn').addEventListener('click', () => this.captureFace());
        this.saveBtn.addEventListener('click', () => this.saveFace());
        document.getElementById('cancelBtn').addEventListener('click', () => this.closeRegisterModal());
        document.getElementById('modalCloseBtn').addEventListener('click', () => this.closeRegisterModal());

        // Clear all
        document.getElementById('clearBtn').addEventListener('click', () => {
            if (confirm('Are you sure you want to clear all registered faces?')) {
                this.faceManager.clearAll();
                this.updateRegisteredCount();
                this.addMessage('ai', "All registered faces have been cleared. 🗑️");
            }
        });

        // Name input → enable save
        this.nameInput.addEventListener('input', () => {
            this.saveBtn.disabled = !(this.capturedDescriptor && this.nameInput.value.trim());
        });

        // Keyboard: Enter to save
        this.nameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !this.saveBtn.disabled) this.saveFace();
        });

        // Close modal on overlay click
        this.registerModal.addEventListener('click', (e) => {
            if (e.target === this.registerModal) this.closeRegisterModal();
        });
    }

    // ==========================================
    // CAMERA
    // ==========================================
    async startCamera() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
            });
            this.video.srcObject = stream;
            await new Promise(resolve => {
                this.video.onloadedmetadata = () => {
                    this.video.play();
                    resolve();
                };
            });
            this.cameraLoading.classList.add('hidden');
            this.setStatus('cameraStatus', 'active');
            console.log('📷 Camera started');
        } catch (err) {
            console.error('❌ Camera error:', err);
            this.cameraLoading.querySelector('p').textContent = 'Camera access denied';
            this.setStatus('cameraStatus', 'error');
            this.addMessage('ai', "⚠️ Could not access your camera. Please allow camera permission and reload.");
        }
    }

    // ==========================================
    // FACE DETECTION LOOP
    // ==========================================
    startDetection() {
        const detect = async () => {
            if (this.video.paused || this.video.ended) return;

            const detections = await this.faceManager.detectFaces(this.video);
            this.drawDetections(detections);

            // Update face count badge
            this.faceCountBadge.textContent = detections.length === 1
                ? '1 face' : `${detections.length} faces`;

            // Try to match faces
            if (detections.length > 0) {
                const match = this.faceManager.matchFace(detections[0].descriptor);
                if (match) {
                    const name = match.label;
                    this.currentUser = name;
                    this.commandProcessor.currentUser = name;
                    this.recognizedBadge.textContent = name;
                    this.recognizedBadge.style.color = '#10b981';

                    // Greet if not recently greeted
                    const now = Date.now();
                    if (!this.lastGreeted[name] || now - this.lastGreeted[name] > CONFIG.GREETING_COOLDOWN) {
                        this.lastGreeted[name] = now;
                        const greetings = [
                            `Hello ${name}! Welcome back! 👋`,
                            `Hey ${name}! Nice to see you! 😊`,
                            `${name}! Great to have you here! ✨`,
                        ];
                        const greeting = greetings[Math.floor(Math.random() * greetings.length)];
                        this.addMessage('ai', greeting);
                        this.voiceAssistant.speak(greeting.replace(/[^\w\s!.,?']/g, ''));
                    }
                } else {
                    this.currentUser = null;
                    this.commandProcessor.currentUser = null;
                    this.recognizedBadge.textContent = 'Unknown';
                    this.recognizedBadge.style.color = '';
                }
            } else {
                this.currentUser = null;
                this.commandProcessor.currentUser = null;
                this.recognizedBadge.textContent = 'No face';
                this.recognizedBadge.style.color = '';
            }

            this.detectionLoop = setTimeout(detect, CONFIG.DETECTION_INTERVAL);
        };

        detect();
    }

    drawDetections(detections) {
        const canvas = this.overlay;
        const displaySize = { width: this.video.videoWidth, height: this.video.videoHeight };

        // Match canvas to video resolution
        canvas.width = displaySize.width;
        canvas.height = displaySize.height;

        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (detections.length === 0) return;

        const resized = faceapi.resizeResults(detections, displaySize);

        resized.forEach(det => {
            const box = det.detection.box;
            // Mirror the x coordinate (since video is mirrored)
            const mirroredX = displaySize.width - box.x - box.width;

            // Draw box
            ctx.strokeStyle = '#a855f7';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.strokeRect(mirroredX, box.y, box.width, box.height);
            ctx.setLineDash([]);

            // Corner accents
            const cornerLen = 15;
            ctx.strokeStyle = '#06b6d4';
            ctx.lineWidth = 3;
            ctx.setLineDash([]);

            // Top-left
            ctx.beginPath();
            ctx.moveTo(mirroredX, box.y + cornerLen);
            ctx.lineTo(mirroredX, box.y);
            ctx.lineTo(mirroredX + cornerLen, box.y);
            ctx.stroke();

            // Top-right
            ctx.beginPath();
            ctx.moveTo(mirroredX + box.width - cornerLen, box.y);
            ctx.lineTo(mirroredX + box.width, box.y);
            ctx.lineTo(mirroredX + box.width, box.y + cornerLen);
            ctx.stroke();

            // Bottom-left
            ctx.beginPath();
            ctx.moveTo(mirroredX, box.y + box.height - cornerLen);
            ctx.lineTo(mirroredX, box.y + box.height);
            ctx.lineTo(mirroredX + cornerLen, box.y + box.height);
            ctx.stroke();

            // Bottom-right
            ctx.beginPath();
            ctx.moveTo(mirroredX + box.width - cornerLen, box.y + box.height);
            ctx.lineTo(mirroredX + box.width, box.y + box.height);
            ctx.lineTo(mirroredX + box.width, box.y + box.height - cornerLen);
            ctx.stroke();

            // Label
            const match = this.faceManager.matchFace(det.descriptor);
            const label = match ? match.label : 'Unknown';
            const labelColor = match ? '#10b981' : '#f59e0b';

            ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
            ctx.fillRect(mirroredX, box.y - 28, ctx.measureText(label).width + 20, 26);

            ctx.font = '14px Inter, sans-serif';
            ctx.fillStyle = labelColor;
            ctx.fillText(label, mirroredX + 10, box.y - 10);
        });
    }

    // ==========================================
    // VOICE
    // ==========================================
    toggleMic() {
        if (this.voiceAssistant.isListening) {
            this.voiceAssistant.stopListening();
        } else {
            this.voiceAssistant.startListening();
        }
    }

    updateMicUI(listening) {
        const micIcon = this.micBtn.querySelector('.mic-icon');
        const stopIcon = this.micBtn.querySelector('.stop-icon');

        if (listening) {
            this.micBtn.classList.add('listening');
            micIcon.style.display = 'none';
            stopIcon.style.display = 'block';
            this.voiceVisualizer.classList.add('active');
            this.voiceStatusText.textContent = 'Listening...';
        } else {
            this.micBtn.classList.remove('listening');
            micIcon.style.display = 'block';
            stopIcon.style.display = 'none';
            this.voiceVisualizer.classList.remove('active');
            this.voiceStatusText.textContent = 'Click mic to speak';
        }
    }

    async handleVoiceInput(text) {
        this.addMessage('user', text);
        const response = this.commandProcessor.process(text);
        this.addMessage('ai', response);

        // Speak the response (strip emojis for cleaner speech)
        const speakText = response.replace(/[^\w\s!.,?;:'"()\-\n]/g, '').replace(/\n/g, '. ');
        await this.voiceAssistant.speak(speakText);
    }

    // ==========================================
    // CHAT MESSAGES
    // ==========================================
    addMessage(type, text) {
        const msg = document.createElement('div');
        msg.className = `message ${type}`;

        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        avatar.textContent = type === 'ai' ? '🤖' : '👤';

        const content = document.createElement('div');
        content.className = 'message-content';

        // Support line breaks
        const lines = text.split('\n');
        lines.forEach(line => {
            const p = document.createElement('p');
            p.textContent = line;
            content.appendChild(p);
        });

        msg.appendChild(avatar);
        msg.appendChild(content);
        this.chatLog.appendChild(msg);
        this.chatLog.scrollTop = this.chatLog.scrollHeight;
    }

    // ==========================================
    // FACE REGISTRATION MODAL
    // ==========================================
    openRegisterModal() {
        this.registerModal.classList.add('active');
        this.capturedDescriptor = null;
        this.nameInput.value = '';
        this.saveBtn.disabled = true;
        this.captureHint.textContent = 'Position your face in the camera and click Capture';
        this.captureHint.classList.remove('captured');

        // Draw current video frame on canvas
        this.drawPreview();
    }

    drawPreview() {
        if (!this.registerModal.classList.contains('active')) return;
        const ctx = this.captureCanvas.getContext('2d');
        ctx.save();
        ctx.translate(this.captureCanvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(this.video, 0, 0, this.captureCanvas.width, this.captureCanvas.height);
        ctx.restore();
        requestAnimationFrame(() => this.drawPreview());
    }

    async captureFace() {
        const detections = await this.faceManager.detectFaces(this.video);
        if (detections.length === 0) {
            this.captureHint.textContent = '❌ No face detected! Make sure your face is visible.';
            this.captureHint.classList.remove('captured');
            return;
        }

        if (detections.length > 1) {
            this.captureHint.textContent = '⚠️ Multiple faces detected. Please show only one face.';
            this.captureHint.classList.remove('captured');
            return;
        }

        this.capturedDescriptor = detections[0].descriptor;
        this.captureHint.textContent = '✅ Face captured! Enter your name and click Save.';
        this.captureHint.classList.add('captured');
        this.nameInput.focus();
        this.saveBtn.disabled = !this.nameInput.value.trim();
    }

    saveFace() {
        const name = this.nameInput.value.trim();
        if (!name || !this.capturedDescriptor) return;

        this.faceManager.registerFace(name, this.capturedDescriptor);
        this.closeRegisterModal();
        this.updateRegisteredCount();

        const msg = `Face registered for "${name}"! I'll recognize you now. 🎉`;
        this.addMessage('ai', msg);
        this.voiceAssistant.speak(`Face registered for ${name}. I'll recognize you now!`);
    }

    closeRegisterModal() {
        this.registerModal.classList.remove('active');
        this.capturedDescriptor = null;
    }

    // ==========================================
    // UTILITIES
    // ==========================================
    setStatus(chipId, state) {
        const chip = document.getElementById(chipId);
        chip.classList.remove('active', 'error');
        if (state) chip.classList.add(state);
    }

    updateRegisteredCount() {
        const count = this.faceManager.registeredFaces.length;
        document.querySelector('#registeredCount .count-num').textContent = count;
    }
}

// ==========================================
// BOOT
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    window.nexusApp = new NexusApp();
});
