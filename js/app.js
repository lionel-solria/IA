
import { analyzeFrames, SYSTEM_INSTRUCTION } from '../services/geminiService.js';
import { VideoDB } from './db.js';

// --- User Management ---
class UserManager {
    constructor() {
        this.users = JSON.parse(localStorage.getItem('BOVISCAN_USERS')) || [
            { login: 'adm', password: '123', role: 'analyse', label: 'Administrateur' },
            { login: 'client', password: 'client', role: 'client', label: 'Client Utilisateur' }
        ];
        this.save();
    }

    save() {
        localStorage.setItem('BOVISCAN_USERS', JSON.stringify(this.users));
    }

    authenticate(login, password) {
        return this.users.find(u => u.login === login && u.password === password);
    }

    addUser(login, password, role, label) {
        if (this.users.find(u => u.login === login)) {
            throw new Error('Utilisateur existant');
        }
        this.users.push({ login, password, role, label });
        this.save();
    }

    deleteUser(login) {
        if (login === 'adm') return; // Protect admin
        this.users = this.users.filter(u => u.login !== login);
        this.save();
    }

    getAll() {
        return this.users;
    }
}

// --- Resource Management ---
class ResourceManager {
    constructor() {
        this.files = JSON.parse(localStorage.getItem('BOVISCAN_RESOURCES')) || [];
    }

    registerFile(name, type = 'local', originalName = null) {
        // Avoid duplicates based on the stored name (which might be prefixed)
        this.files = this.files.filter(f => f.name !== name);

        this.files.unshift({
            id: Math.random().toString(36).substr(2, 9),
            name: name,
            originalName: originalName || name,
            type: type,
            date: new Date().toLocaleDateString(),
            path: type === 'local' ? `./resources/${name}` : `db://${name}`
        });
        localStorage.setItem('BOVISCAN_RESOURCES', JSON.stringify(this.files));
    }

    getAll() {
        return this.files;
    }
}


// --- Global State ---
const userManager = new UserManager();
const resourceManager = new ResourceManager();
const videoDB = new VideoDB();

let state = {
    user: null,
    view: 'LOGIN',
    uploads: resourceManager.getAll(),
    analysis: {
        videoUrl: null,
        videoName: null,
        isAnalyzing: false,
        progress: 0,
        result: null,
        logs: [],
        videoDuration: 0,
        selectedProtocolText: null,
        selectedProtocolName: null
    },
    tempSelectedProtocolId: null
};

// --- Utils ---
const getEl = (id) => document.getElementById(id);

// --- App Logic ---

export const initApp = () => {
    render();
    setupEventListeners();
};

const setupEventListeners = () => {
    // Login Form
    getEl('login-form').addEventListener('submit', handleLogin);

    // Logout
    getEl('btn-logout').addEventListener('click', handleLogout);

    // Navigation
    getEl('nav-analysis').addEventListener('click', () => setView('ANALYSIS_DASHBOARD'));
    getEl('nav-client').addEventListener('click', () => setView('CLIENT_DASHBOARD'));
    getEl('nav-users').addEventListener('click', () => setView('USER_MANAGEMENT'));
    getEl('nav-protocols').addEventListener('click', () => setView('PROTOCOL_MANAGEMENT'));

    // Client Dashboard
    getEl('client-file-input').addEventListener('change', handleClientFileUpload);

    // Analysis Dashboard
    getEl('analysis-file-input').addEventListener('change', handleAnalysisFileSelect);
    getEl('btn-start-analysis').addEventListener('click', initiateAnalysisFlow);
    getEl('btn-show-protocol').addEventListener('click', () => {
        getEl('protocol-content').textContent = state.analysis.selectedProtocolText || SYSTEM_INSTRUCTION;
        getEl('protocol-viewer-title').textContent = state.analysis.selectedProtocolName || "Protocole Standard";
        getEl('protocol-modal').classList.remove('hidden');
    });
    getEl('close-protocol-viewer').addEventListener('click', () => {
        getEl('protocol-modal').classList.add('hidden');
    });
    getEl('btn-download-pdf').addEventListener('click', downloadPDF);
    getEl('btn-upload-report').addEventListener('click', () => {
        alert("Rapport envoyé sur le serveur (Simulation). La vidéo reste en local.");
        getEl('btn-upload-report').innerHTML = '<i class="fa-solid fa-check mr-1"></i> Envoyé';
        getEl('btn-upload-report').classList.remove('bg-blue-600/20', 'text-blue-400', 'border-blue-600/50');
        getEl('btn-upload-report').classList.add('bg-emerald-600/20', 'text-emerald-400', 'border-emerald-600/50');
    });

    getEl('video-player').addEventListener('loadedmetadata', (e) => {
        state.analysis.videoDuration = e.target.duration;
    });

    // Protocol Management
    getEl('btn-add-protocol').addEventListener('click', handleAddProtocol);
    getEl('protocol-file-input').addEventListener('change', (e) => {
        const fileName = e.target.files[0]?.name || "Choisir un fichier PDF...";
        getEl('protocol-file-label').textContent = fileName;
    });

    // Protocol Selection Modal
    getEl('cancel-protocol-selection').addEventListener('click', () => {
        getEl('protocol-selection-modal').classList.add('hidden');
    });
    getEl('confirm-protocol-selection').addEventListener('click', confirmProtocolSelection);

    // User Management
    getEl('create-user-form').addEventListener('submit', handleCreateUser);

    // API Key Handling
    const savedKey = localStorage.getItem('GEMINI_API_KEY');
    if (savedKey) {
        getEl('api-key-input').value = savedKey;
    }
    getEl('save-api-key').addEventListener('click', () => {
        const key = getEl('api-key-input').value;
        if (key) {
            localStorage.setItem('GEMINI_API_KEY', key);
            alert('Clé API sauvegardée !');
            getEl('api-key-modal').classList.add('hidden');
        }
    });
    getEl('btn-config').addEventListener('click', () => {
        getEl('api-key-modal').classList.remove('hidden');
    });
    getEl('close-modal').addEventListener('click', () => {
        getEl('api-key-modal').classList.add('hidden');
    });
};

// --- Actions ---

const handleLogin = (e) => {
    e.preventDefault();
    const login = getEl('input-login').value;
    const password = getEl('input-password').value;
    const errorEl = getEl('login-error');

    const user = userManager.authenticate(login, password);

    if (user) {
        state.user = user;
        // Default view based on role
        if (user.role === 'analyse') {
            state.view = 'ANALYSIS_DASHBOARD';
        } else {
            state.view = 'CLIENT_DASHBOARD';
        }
        errorEl.classList.add('hidden');
        render();
    } else {
        errorEl.textContent = 'Identifiants invalides';
        errorEl.classList.remove('hidden');
    }
};

const handleLogout = () => {
    state.user = null;
    state.view = 'LOGIN';
    state.analysis = { ...state.analysis, result: null, logs: [], videoUrl: null, videoName: null };
    render();
};

const setView = (viewName) => {
    state.view = viewName;
    render();
};

const handleCreateUser = (e) => {
    e.preventDefault();
    const login = getEl('new-user-login').value;
    const password = getEl('new-user-password').value;
    const role = getEl('new-user-role').value;
    const label = getEl('new-user-label').value;

    try {
        userManager.addUser(login, password, role, label);
        getEl('create-user-form').reset();
        renderUserList();
        alert('Utilisateur créé avec succès');
    } catch (err) {
        alert(err.message);
    }
};

const handleDeleteUser = (login) => {
    if(confirm('Supprimer cet utilisateur ?')) {
        userManager.deleteUser(login);
        renderUserList();
    }
};
window.handleDeleteUser = handleDeleteUser;

const handleClientFileUpload = async (e) => {
    if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        // Prefix with user login to link video to client
        const prefix = state.user.login;
        const prefixedName = `${prefix}_${file.name}`;

        try {
            await videoDB.saveVideo(prefixedName, file);
            resourceManager.registerFile(prefixedName, 'db', file.name);
            state.uploads = resourceManager.getAll();
            renderClientList();
            alert(`Fichier "${file.name}" téléversé avec succès sous le nom "${prefixedName}".`);
        } catch (err) {
            console.error(err);
            alert("Erreur lors de l'enregistrement du fichier.");
        }
    }
};

const handleAnalysisFileSelect = (e) => {
    if (e.target.files && e.target.files[0]) {
        loadVideo(e.target.files[0]);
    }
};

const loadVideo = async (source) => {
    let url;
    let name;
    let existingResult = null;

    if (typeof source === 'string') {
        if (source.startsWith('db://')) {
            name = source.replace('db://', '');
            try {
                const data = await videoDB.getVideoData(name);
                if (data && data.blob) {
                    url = URL.createObjectURL(data.blob);
                    existingResult = data.result;
                } else {
                    addLog(`Erreur: Vidéo introuvable dans la base locale (${name})`);
                    return;
                }
            } catch (err) {
                console.error(err);
                addLog(`Erreur chargement DB: ${err}`);
                return;
            }
        } else {
            url = source;
            name = source.split('/').pop();
        }
    } else {
        url = URL.createObjectURL(source);
        name = source.name;
    }

    state.analysis.videoUrl = url;
    state.analysis.videoName = name;
    state.analysis.result = existingResult;
    state.analysis.logs = [];
    addLog(`Vidéo chargée: ${name}`);
    if (existingResult) {
        addLog("Résultats précédents chargés depuis la base de données.");
    }

    const video = getEl('video-player');
    video.src = url;
    video.load();

    renderAnalysis();
};
window.loadResourceVideo = (path) => {
    loadVideo(path);
    if (state.view !== 'ANALYSIS_DASHBOARD') {
        setView('ANALYSIS_DASHBOARD');
    }
};

window.seekVideo = (time) => {
    const video = getEl('video-player');
    if (video) {
        video.currentTime = time;
        video.play();
    }
};


const addLog = (msg) => {
    state.analysis.logs = [`[${new Date().toLocaleTimeString()}] ${msg}`, ...state.analysis.logs];
    renderLogs();
};

const extractFrames = async (interval = 1) => {
    const video = getEl('video-player');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (!ctx) return [];

    const frames = [];
    const duration = video.duration;

    // Use interval passed from UI (1s, 2s, 5s)
    const totalFrames = Math.floor(duration / interval);

    // Limit to max 400 frames to stay safe on payload size/token limits
    const actualInterval = totalFrames > 400 ? duration / 400 : interval;
    const finalFrameCount = Math.floor(duration / actualInterval);

    // Resize to lower resolution to save tokens/bandwidth
    // 320x180 (16:9) is sufficient for behavior analysis
    canvas.width = 320;
    canvas.height = 180;

    addLog(`Extraction (${finalFrameCount} frames, toutes les ${Math.round(actualInterval*10)/10}s)...`);

    for (let i = 0; i < finalFrameCount; i++) {
        const time = i * actualInterval;
        video.currentTime = time;

        await new Promise(resolve => {
            const onSeeked = () => {
                video.removeEventListener('seeked', onSeeked);
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                // Use slightly lower quality JPEG
                frames.push(canvas.toDataURL('image/jpeg', 0.6));

                // Update progress occasionally
                if (i % 10 === 0) {
                    state.analysis.progress = (i / finalFrameCount) * 40;
                    renderAnalysisStatus();
                }
                resolve();
            };
            video.addEventListener('seeked', onSeeked);
        });
    }
    return frames;
};

// --- Protocol Logic ---

const handleAddProtocol = async () => {
    const nameInput = getEl('new-protocol-name');
    const fileInput = getEl('protocol-file-input');
    const name = nameInput.value.trim();
    const file = fileInput.files[0];

    if (!name || !file) {
        alert("Veuillez entrer un nom et sélectionner un fichier PDF.");
        return;
    }

    try {
        const textContent = await extractTextFromPDF(file);
        await videoDB.saveProtocol({
            name: name,
            filename: file.name,
            content: textContent,
            type: 'pdf'
        });

        nameInput.value = '';
        fileInput.value = '';
        getEl('protocol-file-label').textContent = 'Choisir un fichier PDF...';
        renderProtocolList();
        alert("Protocole ajouté avec succès.");
    } catch (err) {
        console.error(err);
        alert("Erreur lors de l'ajout du protocole: " + err.message);
    }
};

const extractTextFromPDF = async (file) => {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = "";

    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(item => item.str).join(' ');
        fullText += pageText + "\n";
    }
    return fullText;
};

const renderProtocolList = async () => {
    const list = getEl('protocol-list');
    try {
        const protocols = await videoDB.getProtocols();

        if (protocols.length === 0) {
            list.innerHTML = `<tr><td colspan="4" class="px-4 py-3 text-center text-slate-500 italic">Aucun protocole personnalisé.</td></tr>`;
            return;
        }

        list.innerHTML = protocols.map(p => `
            <tr class="border-b border-[#2a2f76] hover:bg-[#11154f]">
                <td class="px-4 py-3 text-sm text-white font-bold">${p.name}</td>
                <td class="px-4 py-3 text-sm text-slate-400">${p.filename || 'N/A'}</td>
                <td class="px-4 py-3 text-sm text-slate-500">${new Date(p.timestamp).toLocaleDateString()}</td>
                <td class="px-4 py-3 text-right">
                    <button onclick="handleDeleteProtocol(${p.id})" class="text-slate-500 hover:text-red-400 transition">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        console.error(err);
        list.innerHTML = `<tr><td colspan="4" class="px-4 py-3 text-center text-red-400">Erreur de chargement.</td></tr>`;
    }
};

const handleDeleteProtocol = async (id) => {
    if(confirm('Supprimer ce protocole ?')) {
        await videoDB.deleteProtocol(id);
        renderProtocolList();
    }
};
window.handleDeleteProtocol = handleDeleteProtocol;

const initiateAnalysisFlow = async () => {
    if (!state.analysis.videoUrl) return;
    if (state.user.role !== 'analyse') {
        alert("Vous n'avez pas les droits.");
        return;
    }

    // Load protocols + Default
    const protocols = await videoDB.getProtocols();
    const list = getEl('protocol-selection-list');

    // Default option
    let html = `
        <div class="flex items-center gap-3 p-3 rounded border border-[#2a2f76] bg-[#0b0f43]/50 cursor-pointer hover:border-emerald-500 transition protocol-option" data-id="default">
            <div class="w-4 h-4 rounded-full border border-slate-500 flex items-center justify-center">
                <div class="w-2 h-2 rounded-full bg-emerald-500 hidden selection-dot"></div>
            </div>
            <div class="flex-1">
                <div class="text-sm font-bold text-white">Protocole Standard (Défaut)</div>
                <div class="text-[10px] text-slate-400">Analyse comportementale générique</div>
            </div>
            <button onclick="previewProtocol('default')" class="text-xs text-blue-400 hover:text-white underline">Voir</button>
        </div>
    `;

    // Custom options
    html += protocols.map(p => `
        <div class="flex items-center gap-3 p-3 rounded border border-[#2a2f76] bg-[#0b0f43]/50 cursor-pointer hover:border-emerald-500 transition protocol-option" data-id="${p.id}">
            <div class="w-4 h-4 rounded-full border border-slate-500 flex items-center justify-center">
                <div class="w-2 h-2 rounded-full bg-emerald-500 hidden selection-dot"></div>
            </div>
            <div class="flex-1">
                <div class="text-sm font-bold text-white">${p.name}</div>
                <div class="text-[10px] text-slate-400">Personnalisé - ${new Date(p.timestamp).toLocaleDateString()}</div>
            </div>
            <button onclick="previewProtocol(${p.id})" class="text-xs text-blue-400 hover:text-white underline">Voir</button>
        </div>
    `).join('');

    list.innerHTML = html;

    // Selection Logic
    const options = list.querySelectorAll('.protocol-option');
    let selectedId = null;

    options.forEach(opt => {
        opt.addEventListener('click', (e) => {
            if(e.target.tagName === 'BUTTON') return; // Ignore preview button click

            // Reset others
            options.forEach(o => {
                o.classList.remove('border-emerald-500', 'bg-[#0b0f43]');
                o.classList.add('border-[#2a2f76]', 'bg-[#0b0f43]/50');
                o.querySelector('.selection-dot').classList.add('hidden');
            });

            // Select current
            opt.classList.remove('border-[#2a2f76]', 'bg-[#0b0f43]/50');
            opt.classList.add('border-emerald-500', 'bg-[#0b0f43]');
            opt.querySelector('.selection-dot').classList.remove('hidden');

            selectedId = opt.getAttribute('data-id');
            getEl('confirm-protocol-selection').disabled = false;

            // Store selected ID in a closure or temp state for confirm button
            state.tempSelectedProtocolId = selectedId;
        });
    });

    getEl('protocol-selection-modal').classList.remove('hidden');
};

window.previewProtocol = async (id) => {
    let content = "";
    let title = "";

    if (id === 'default') {
        content = SYSTEM_INSTRUCTION;
        title = "Protocole Standard";
    } else {
        const protocols = await videoDB.getProtocols();
        const p = protocols.find(p => p.id == id);
        if(p) {
            content = p.content;
            title = p.name;
        }
    }

    getEl('protocol-content').textContent = content;
    getEl('protocol-viewer-title').textContent = title;
    getEl('protocol-modal').classList.remove('hidden');
};

const confirmProtocolSelection = async () => {
    const id = state.tempSelectedProtocolId;
    getEl('protocol-selection-modal').classList.add('hidden');

    let protocolText = null;
    let protocolName = null;

    if (id && id !== 'default') {
        const protocols = await videoDB.getProtocols();
        const p = protocols.find(p => p.id == id);
        if (p) {
            protocolText = p.content;
            protocolName = p.name;
        }
    } else {
        protocolName = "Protocole Standard";
    }

    state.analysis.selectedProtocolText = protocolText;
    state.analysis.selectedProtocolName = protocolName;

    startAnalysis(protocolText);
};

const startAnalysis = async (customProtocolText = null) => {
    if (!state.analysis.videoUrl) return;

    state.analysis.isAnalyzing = true;
    state.analysis.progress = 0;
    state.analysis.result = null;
    renderAnalysis();

    // Get granularity from UI
    const granularitySelect = getEl('analysis-granularity');
    const interval = granularitySelect ? parseFloat(granularitySelect.value) : 2;

    try {
        const frames = await extractFrames(interval);
        addLog(`${frames.length} frames extraites. Analyse en cours...`);
        state.analysis.progress = 50;
        renderAnalysisStatus();

        const apiKey = localStorage.getItem('GEMINI_API_KEY');
        const analysisData = await analyzeFrames(frames, state.analysis.videoDuration, apiKey, customProtocolText);

        state.analysis.progress = 100;
        state.analysis.result = analysisData;

        if (state.analysis.videoName) {
            try {
                await videoDB.saveResult(state.analysis.videoName, analysisData);
                addLog('Résultats sauvegardés dans la base locale.');
            } catch (e) {
                console.warn("Could not save result to DB:", e);
            }
        }

        addLog('Analyse terminée.');

    } catch (error) {
        console.error(error);
        addLog(`Erreur: ${error.message}`);
        if (error.message.includes("API Key")) {
            getEl('api-key-modal').classList.remove('hidden');
        }
    } finally {
        state.analysis.isAnalyzing = false;
        renderAnalysis();
    }
};

const downloadPDF = () => {
    if (!state.analysis.result) return;

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const result = state.analysis.result;

    // Title
    doc.setFontSize(22);
    doc.setTextColor(11, 15, 67); // Navy color
    doc.text("Rapport d'Analyse BoviScan", 14, 20);

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Généré le: ${new Date().toLocaleString()}`, 14, 28);
    doc.text(`Vidéo: ${state.analysis.videoName || 'Inconnu'}`, 14, 33);
    doc.text(`Protocole: ${state.analysis.selectedProtocolName || 'Standard'}`, 14, 38);

    // Summary
    doc.setFontSize(16);
    doc.setTextColor(0);
    doc.text("Résumé", 14, 50);
    doc.setFontSize(12);
    doc.setTextColor(50);
    const summaryLines = doc.splitTextToSize(result.summary || "Aucun résumé disponible.", 180);
    doc.text(summaryLines, 14, 57);

    let currentY = 57 + (summaryLines.length * 7);

    // Relevance and Body Parts (New)
    doc.setFontSize(16);
    doc.setTextColor(0);
    doc.text("Pertinence et Visibilité", 14, currentY + 10);
    doc.setFontSize(10);
    doc.setTextColor(50);

    if (result.relevance) {
        doc.text(`Score Pertinence: ${result.relevance.score}/100`, 14, currentY + 18);
        const relDesc = doc.splitTextToSize(result.relevance.description || "", 180);
        doc.text(relDesc, 14, currentY + 23);
        currentY += 15 + (relDesc.length * 5);
    } else {
        currentY += 15;
    }

    if (result.bodyParts) {
        doc.text(`Nez: ${result.bodyParts.nose || '--'}`, 14, currentY);
        doc.text(`Langue: ${result.bodyParts.tongue || '--'}`, 70, currentY);
        doc.text(`Oreilles: ${result.bodyParts.ears || '--'}`, 130, currentY);
        currentY += 10;
    }

    // Social Interactions
    if (result.socialInteractions) {
        doc.setFontSize(12);
        doc.setTextColor(0);
        doc.text("Interactions Sociales", 14, currentY);
        doc.setFontSize(10);
        doc.setTextColor(50);
        const socLines = doc.splitTextToSize(typeof result.socialInteractions === 'string' ? result.socialInteractions : (result.socialInteractions.description || "N/A"), 180);
        doc.text(socLines, 14, currentY + 7);
        currentY += 10 + (socLines.length * 5);
    }

    // Scores
    doc.setFontSize(16);
    doc.setTextColor(0);
    doc.text("Indicateurs de Performance", 14, currentY + 10);

    doc.setFontSize(12);
    doc.setTextColor(50);
    doc.text(`Ingestion: ${result.ingestionPercentage}%`, 14, currentY + 20);
    doc.text(`Tri (Sorting): ${result.sortingPercentage}%`, 80, currentY + 20);
    doc.text(`Inactivité: ${result.idlingPercentage}%`, 140, currentY + 20);

    doc.text(`Intensité Tri: ${result.sortingIntensityScore}/10`, 14, currentY + 30);
    doc.text(`Stabilité Tête: ${result.headStabilityScore}/10`, 80, currentY + 30);
    doc.text(`Engagement: ${result.feedEngagementScore}/10`, 140, currentY + 30);

    currentY += 45;

    // Methodology
    doc.setFontSize(16);
    doc.setTextColor(0);
    doc.text("Méthodologie IA", 14, currentY);
    doc.setFontSize(10);
    doc.setTextColor(60);
    const methLines = doc.splitTextToSize(result.methodology || "Non spécifiée.", 180);
    doc.text(methLines, 14, currentY + 7);

    currentY += 15 + (methLines.length * 5);

    // Event Synthesis (New)
    if (result.eventSynthesis && result.eventSynthesis.length > 0) {
        doc.addPage();
        doc.setFontSize(16);
        doc.setTextColor(0);
        doc.text("Synthèse des Événements", 14, 20);

        const synthesisData = result.eventSynthesis.map(item => [
            item.timeRange,
            item.action,
            item.summary
        ]);

        doc.autoTable({
            startY: 25,
            head: [['Période', 'Action', 'Résumé']],
            body: synthesisData,
            theme: 'grid',
            headStyles: { fillColor: [42, 47, 118] }, // #2a2f76
            styles: { fontSize: 10 },
            columnStyles: {
                0: { cellWidth: 30 },
                1: { cellWidth: 30 },
                2: { cellWidth: 'auto' }
            }
        });
        currentY = doc.lastAutoTable.finalY + 15;
    } else {
        doc.addPage();
        currentY = 20;
    }

    // Timeline Table
    doc.setFontSize(16);
    doc.setTextColor(0);
    doc.text("Chronologie Détaillée", 14, currentY);

    const tableData = result.timeline.map(item => [
        item.timestamp,
        item.action,
        item.description
    ]);

    doc.autoTable({
        startY: currentY + 5,
        head: [['Temps', 'Action', 'Détails']],
        body: tableData,
        theme: 'striped',
        headStyles: { fillColor: [11, 15, 67] },
        styles: { fontSize: 10 },
        columnStyles: {
            0: { cellWidth: 20 },
            1: { cellWidth: 30 },
            2: { cellWidth: 'auto' } // Allow description to take up remaining space
        }
    });

    doc.save("boviscan_rapport.pdf");
};


// --- Rendering ---

const render = () => {
    ['view-login', 'view-client', 'view-analysis', 'view-users', 'view-protocols'].forEach(id => {
        const el = getEl(id);
        if(el) el.classList.add('hidden');
    });

    const header = getEl('app-header');
    if (state.user) {
        header.classList.remove('hidden');
        getEl('user-label').textContent = state.user.label;
        getEl('user-role').textContent = state.user.role;

        const adminNav = getEl('admin-nav');
        adminNav.classList.remove('hidden'); // Visible for all, but items might be restricted conceptually

        if (state.user.role !== 'analyse') {
            getEl('nav-users').classList.add('hidden');
            getEl('nav-protocols').classList.add('hidden');
            getEl('btn-config').classList.add('hidden');
        } else {
            getEl('nav-users').classList.remove('hidden');
            getEl('nav-protocols').classList.remove('hidden');
            getEl('btn-config').classList.remove('hidden');
        }

        ['nav-analysis', 'nav-client', 'nav-users', 'nav-protocols'].forEach(id => {
            const el = getEl(id);
            if(el) {
                el.classList.remove('bg-emerald-600', 'text-white');
                el.classList.add('text-slate-400');
            }
        });

        let activeNavId = null;
        if (state.view === 'ANALYSIS_DASHBOARD') activeNavId = 'nav-analysis';
        else if (state.view === 'CLIENT_DASHBOARD') activeNavId = 'nav-client';
        else if (state.view === 'USER_MANAGEMENT') activeNavId = 'nav-users';
        else if (state.view === 'PROTOCOL_MANAGEMENT') activeNavId = 'nav-protocols';

        if (activeNavId && getEl(activeNavId)) {
            getEl(activeNavId).classList.add('bg-emerald-600', 'text-white');
            getEl(activeNavId).classList.remove('text-slate-400');
        }

    } else {
        header.classList.add('hidden');
    }

    switch (state.view) {
        case 'LOGIN':
            getEl('view-login').classList.remove('hidden');
            break;
        case 'CLIENT_DASHBOARD':
            getEl('view-client').classList.remove('hidden');
            renderClientList();
            break;
        case 'ANALYSIS_DASHBOARD':
            getEl('view-analysis').classList.remove('hidden');
            renderAnalysis();
            renderResourceLibrary();
            break;
        case 'USER_MANAGEMENT':
            getEl('view-users').classList.remove('hidden');
            renderUserList();
            break;
        case 'PROTOCOL_MANAGEMENT':
            getEl('view-protocols').classList.remove('hidden');
            renderProtocolList();
            break;
    }
};

const renderClientList = () => {
    const list = getEl('client-file-list');

    // Filter uploads: if user is client, only show files starting with their login prefix
    let uploads = resourceManager.getAll();
    if (state.user && state.user.role === 'client') {
        uploads = uploads.filter(f => f.name.startsWith(state.user.login + '_'));
    }
    state.uploads = uploads;

    if (state.uploads.length === 0) {
        list.innerHTML = '<p class="text-slate-500 italic">Aucun fichier enregistré.</p>';
        return;
    }

    list.innerHTML = state.uploads.map(file => `
        <li class="flex items-center justify-between p-4 bg-[#0b0f43]/50 rounded-lg border border-[#2a2f76]">
            <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded bg-emerald-900/30 flex items-center justify-center text-emerald-400">
                    <i class="fa-solid fa-film"></i>
                </div>
                <div>
                    <p class="font-medium text-slate-200">${file.name}</p>
                    <p class="text-xs text-slate-500">${file.date}</p>
                    <p class="text-[10px] text-slate-600 font-mono">${file.path}</p>
                </div>
            </div>
            <div class="flex gap-2">
                 <button onclick="loadResourceVideo('${file.path}')" class="px-3 py-1 bg-emerald-500/10 text-emerald-500 text-xs rounded-full border border-emerald-500/20 hover:bg-emerald-500 hover:text-white transition">
                    <i class="fa-solid fa-eye"></i> Voir
                </button>
            </div>
        </li>
    `).join('');
};

const renderResourceLibrary = async () => {
    const libContainer = getEl('resource-library-list');
    const resources = resourceManager.getAll();

    if (resources.length === 0) {
        libContainer.innerHTML = '<p class="text-slate-500 text-xs italic p-4 text-center">Aucune ressource disponible.</p>';
        return;
    }

    // Prepare items with analysis check
    const items = await Promise.all(resources.map(async (file) => {
        let hasAnalysis = false;
        if (file.type === 'db') {
             // Check DB without full load if possible, or just load meta
             try {
                const data = await videoDB.getVideoData(file.name);
                if (data && data.result) hasAnalysis = true;
             } catch(e) {}
        }

        return `
        <div onclick="loadResourceVideo('${file.path}')" class="p-3 mb-2 rounded border border-[#2a2f76] bg-[#0b0f43]/50 hover:bg-[#2a2f76] cursor-pointer transition flex items-center gap-3 group relative">
            <div class="text-emerald-500 text-lg group-hover:scale-110 transition"><i class="fa-solid fa-play-circle"></i></div>
            <div class="flex-1 overflow-hidden">
                <div class="text-sm font-bold text-white truncate">${file.name}</div>
                <div class="text-[10px] text-slate-400 truncate">${file.date}</div>
            </div>
            ${hasAnalysis ? '<div class="absolute top-2 right-2 text-emerald-400" title="Analyse Disponible"><i class="fa-solid fa-clipboard-check"></i></div>' : ''}
        </div>`;
    }));

    libContainer.innerHTML = items.join('');
};

const renderUserList = () => {
    const list = getEl('user-list');
    const users = userManager.getAll();

    list.innerHTML = users.map(u => `
        <tr class="border-b border-[#2a2f76] hover:bg-[#11154f]">
            <td class="px-4 py-3 text-sm text-white">${u.label}</td>
            <td class="px-4 py-3 text-sm text-slate-400">${u.login}</td>
            <td class="px-4 py-3 text-sm">
                <span class="px-2 py-0.5 rounded text-xs border ${u.role === 'analyse' ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}">
                    ${u.role}
                </span>
            </td>
            <td class="px-4 py-3 text-right">
                ${u.login !== 'adm' ? `
                    <button onclick="handleDeleteUser('${u.login}')" class="text-slate-500 hover:text-red-400 transition">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                ` : ''}
            </td>
        </tr>
    `).join('');
};

const renderLogs = () => {
    const logContainer = getEl('analysis-logs');
    logContainer.innerHTML = state.analysis.logs.map(log => `
        <div class="mb-1 border-b border-white/5 pb-1 last:border-0">
            <span class="text-emerald-500 mr-2">➜</span>${log}
        </div>
    `).join('');
};

const renderAnalysisStatus = () => {
    const btn = getEl('btn-start-analysis');
    const overlay = getEl('analysis-overlay');
    const progressText = getEl('analysis-progress-text');

    // Check Permission for Start Button
    if (!state.user || state.user.role !== 'analyse') {
        btn.classList.add('hidden');
    } else {
        btn.classList.remove('hidden');
    }

    if (state.analysis.isAnalyzing) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Traitement...';
        btn.classList.add('bg-slate-700', 'cursor-not-allowed');
        btn.classList.remove('bg-emerald-600', 'hover:bg-emerald-500');

        overlay.classList.remove('hidden');
        progressText.textContent = `${Math.round(state.analysis.progress)}%`;
    } else {
        btn.disabled = !state.analysis.videoUrl;
        btn.innerHTML = '<i class="fa-solid fa-play"></i> Lancer l\'Analyse';
        if (state.analysis.videoUrl) {
            btn.classList.remove('bg-slate-700', 'cursor-not-allowed');
            btn.classList.add('bg-emerald-600', 'hover:bg-emerald-500');
        } else {
            btn.classList.add('bg-slate-700', 'cursor-not-allowed');
            btn.classList.remove('bg-emerald-600', 'hover:bg-emerald-500');
        }
        overlay.classList.add('hidden');
    }
};

const renderAnalysis = () => {
    renderLogs();
    renderAnalysisStatus();
    renderResults();

    const noVideo = getEl('no-video-placeholder');
    const video = getEl('video-player');

    if (state.analysis.videoUrl) {
        noVideo.classList.add('hidden');
        video.classList.remove('hidden');
    } else {
        noVideo.classList.remove('hidden');
        video.classList.add('hidden');
    }
};

const renderResults = () => {
    const resultContainer = getEl('analysis-results');
    const emptyState = getEl('results-empty');
    const content = getEl('results-content');

    const result = state.analysis.result;

    if (!result) {
        emptyState.classList.remove('hidden');
        content.classList.add('hidden');
        getEl('timeline-empty').classList.remove('hidden');
        getEl('timeline-content').innerHTML = '';
        getEl('btn-download-pdf').classList.add('hidden');
        return;
    }

    emptyState.classList.add('hidden');
    content.classList.remove('hidden');
    getEl('btn-download-pdf').classList.remove('hidden');
    getEl('btn-upload-report').classList.remove('hidden');

    // Confidence
    getEl('result-confidence').textContent = `Confiance: ${Math.round(result.confidence * 100)}%`;

    // Pie Chart
    const pie = getEl('pie-chart-visual');
    const p1 = result.ingestionPercentage;
    const p2 = p1 + result.sortingPercentage;
    pie.style.background = `conic-gradient(
        #10b981 0% ${p1}%,
        #f59e0b ${p1}% ${p2}%,
        #ef4444 ${p2}% 100%
    )`;

    getEl('pie-value-ingestion').textContent = `${result.ingestionPercentage}%`;
    getEl('pie-value-sorting').textContent = `${result.sortingPercentage}%`;
    getEl('pie-value-idling').textContent = `${result.idlingPercentage}%`;
    getEl('pie-center-text').textContent = `${result.ingestionPercentage}%`;

    // Scores
    renderScoreBar('score-sorting', result.sortingIntensityScore, result.sortingIntensityScore > 5 ? '#ef4444' : '#10b981');
    renderScoreBar('score-head', result.headStabilityScore, result.headStabilityScore > 6 ? '#10b981' : '#f59e0b');
    renderScoreBar('score-engagement', result.feedEngagementScore, '#3b82f6');

    // Methodology Display
    const methText = getEl('methodology-text');
    if (methText) {
        methText.textContent = result.methodology || "Non spécifiée.";
    }

    // Relevance & Body Parts
    if (result.relevance) {
        getEl('relevance-score').textContent = `${result.relevance.score}/100`;
        getEl('relevance-text').textContent = result.relevance.description || "";
    }
    if (result.bodyParts) {
        getEl('duration-nose').textContent = result.bodyParts.nose || "--";
        getEl('duration-tongue').textContent = result.bodyParts.tongue || "--";
        getEl('duration-ears').textContent = result.bodyParts.ears || "--";
    }
    if (result.socialInteractions) {
        getEl('social-interactions').textContent = typeof result.socialInteractions === 'string' ? result.socialInteractions : (result.socialInteractions.description || "N/A");
    }

    // Temporal Chart
    renderTemporalChart(result.timeline);

    // Recommendations
    const recList = getEl('recommendations-list');
    recList.innerHTML = result.recommendations.slice(0, 3).map(rec => `
        <li class="flex gap-2">
            <i class="fa-solid fa-lightbulb text-purple-400 mt-0.5"></i>
            <span>${rec}</span>
        </li>
    `).join('');

    // Timeline
    getEl('timeline-empty').classList.add('hidden');
    const timelineContainer = getEl('timeline-content');

    // Check if we have synthesized events
    const eventsToDisplay = (result.eventSynthesis && result.eventSynthesis.length > 0) ? result.eventSynthesis : result.timeline;

    // If we have synthesized events, let's display them in a slightly different way or mix them
    // For now, I'll stick to the detailed timeline but maybe I should add a "Grouped" view toggle?
    // The user asked for "Dans la chronologie des évènements, regroupe les évènements communs pour faire une synthèse."
    // So let's render the synthesis if available, or fallback to detailed.

    if (result.eventSynthesis && result.eventSynthesis.length > 0) {
        timelineContainer.innerHTML = result.eventSynthesis.map((event, index) => {
            let icon = 'fa-clock';
            let colorClass = 'bg-blue-600';

            if (event.action === 'Ingestion') {
                icon = 'fa-leaf';
                colorClass = 'bg-emerald-500';
            } else if (event.action === 'Tri') {
                icon = 'fa-filter';
                colorClass = 'bg-amber-500';
            }

            return `
            <div class="relative pl-6 pb-2 group">
                <div class="absolute left-[11px] top-6 bottom-0 w-0.5 bg-[#2a2f76]"></div>
                <div class="absolute left-0 top-1.5 w-6 h-6 rounded-full border-4 border-[#11154f] flex items-center justify-center text-[10px] ${colorClass} text-white">
                    <i class="fa-solid ${icon}"></i>
                </div>
                <div class="ml-2 p-3 rounded-lg border text-sm bg-[#0b0f43] border-[#2a2f76]">
                    <div class="flex justify-between items-start mb-1">
                        <span class="font-bold text-slate-200">${event.action}</span>
                        <span class="text-xs font-mono text-slate-500 bg-[#11154f] px-1.5 py-0.5 rounded border border-[#2a2f76]">${event.timeRange}</span>
                    </div>
                    <p class="text-xs text-slate-400 leading-snug">${event.summary}</p>
                </div>
            </div>`;
        }).join('');
    } else {
        // Fallback to detailed timeline
        timelineContainer.innerHTML = result.timeline.map((event, index) => {
            let icon = 'fa-pause';
            let colorClass = 'bg-slate-600';
            let shadow = '';

            if (event.action === 'Ingestion') {
                icon = 'fa-leaf';
                colorClass = 'bg-emerald-500';
                shadow = 'shadow-[0_0_10px_rgba(16,185,129,0.5)]';
            } else if (event.action === 'Tri') {
                icon = 'fa-filter';
                colorClass = 'bg-amber-500';
                shadow = 'shadow-[0_0_10px_rgba(245,158,11,0.5)]';
            }

            const isLast = index === result.timeline.length - 1;
            const startTime = event.startTime || 0;

            return `
                <div class="relative pl-6 pb-2 group" onclick="seekVideo(${startTime})" style="cursor: pointer;">
                    ${!isLast ? '<div class="absolute left-[11px] top-6 bottom-0 w-0.5 bg-[#2a2f76] group-hover:bg-slate-600 transition-colors"></div>' : ''}

                    <div class="absolute left-0 top-1.5 w-6 h-6 rounded-full border-4 border-[#11154f] flex items-center justify-center text-[10px] ${colorClass} text-white ${shadow}">
                        <i class="fa-solid ${icon}"></i>
                    </div>

                    <div class="ml-2 p-3 rounded-lg border text-sm transition-all hover:translate-x-1 ${event.isNegativeBehavior ? 'bg-red-500/10 border-red-500/30 hover:border-red-500/50' : 'bg-[#0b0f43] border-[#2a2f76] hover:border-slate-500'}">
                        <div class="flex justify-between items-start mb-1">
                            <span class="font-bold ${event.isNegativeBehavior ? 'text-red-300' : 'text-slate-200'}">
                                ${event.action}
                            </span>
                            <span class="text-xs font-mono text-slate-500 bg-[#11154f] px-1.5 py-0.5 rounded border border-[#2a2f76]">
                                ${event.timestamp}
                            </span>
                        </div>
                        <p class="text-xs text-slate-400 leading-snug">
                            ${event.description}
                        </p>
                    </div>
                </div>
            `;
        }).join('');
    }
};

const renderScoreBar = (id, score, color) => {
    const container = getEl(id);
    container.querySelector('.score-val').textContent = `${score}/10`;
    container.querySelector('.score-val').style.color = color;
    container.querySelector('.score-bar-fill').style.width = `${score * 10}%`;
    container.querySelector('.score-bar-fill').style.backgroundColor = color;
};

const renderTemporalChart = (timeline) => {
    const canvas = getEl('temporal-chart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width = canvas.parentElement.offsetWidth;
    const height = canvas.height = canvas.parentElement.offsetHeight;

    ctx.clearRect(0, 0, width, height);

    // Prepare data points based on start times
    // Mapping actions to intensity levels for visualization
    // Ingestion = 8, Tri = 4, Pause = 1
    const points = timeline.map(t => {
        let val = 1; // Pause/Default
        if (t.action === 'Ingestion') val = 8;
        if (t.action === 'Tri') val = 4;
        return { t: t.startTime, v: val };
    });

    if (points.length < 2) return;

    const maxTime = points[points.length - 1].t || 60; // default 60s if missing

    ctx.beginPath();
    ctx.moveTo(0, height);

    points.forEach((p, i) => {
        const x = (p.t / maxTime) * width;
        const y = height - (p.v / 10) * height; // Scale 0-10

        // Step chart style
        if (i > 0) {
            const prevP = points[i-1];
            const prevX = (prevP.t / maxTime) * width;
            const prevY = height - (prevP.v / 10) * height;
            ctx.lineTo(x, prevY); // horizontal line to current X
        }
        ctx.lineTo(x, y);
    });

    // Finish line
    ctx.lineTo(width, height);
    ctx.closePath();

    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, 'rgba(16, 185, 129, 0.5)'); // Emerald top
    gradient.addColorStop(1, 'rgba(11, 15, 67, 0.1)'); // Dark bottom

    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Axes
    ctx.fillStyle = '#94a3b8'; // Slate 400
    ctx.font = '10px sans-serif';

    // Y Axis Labels
    ctx.fillText('Ingestion', 2, height * 0.2);
    ctx.fillText('Tri', 2, height * 0.6);
    ctx.fillText('Pause', 2, height - 2);

    // X Axis Labels (Time)
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(maxTime)}s`, width - 2, height - 2);
    ctx.textAlign = 'left';
    ctx.fillText('0s', 2, height - 2);
};

// Start
initApp();
