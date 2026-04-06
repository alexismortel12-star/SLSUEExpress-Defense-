// ==========================================
// 1. FIREBASE INITIALIZATION
// ==========================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { getDatabase, ref, onValue, push, update, get, set, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";
import { getStorage, ref as sRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-storage.js";

const firebaseConfig = {
    apiKey: "AIzaSyCA9WYXtv_-SBu0mXuenjIweUjgm8qza9Y",
    authDomain: "slsu-eexpress-plus.firebaseapp.com",
    databaseURL: "https://slsu-eexpress-plus-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "slsu-eexpress-plus",
    storageBucket: "slsu-eexpress-plus.firebasestorage.app",
    messagingSenderId: "1077938592700",
    appId: "1:1077938592700:web:0616ecbb43c611c8c269b9"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth();
const db = getDatabase(app);
const storage = getStorage(app);

// ==========================================
// 2. GLOBAL STATE & ENTERPRISE UTILITIES
// ==========================================
let lastOccupiedState = { 1: false, 2: false };
let selPayment = "Prepaid";
let walletBal = 0.00;

let html5QrCode = null; 
let currentRetrievingLocker = 0;
let expectedRetrievalToken = "";
let currentActiveTxnId = "";
window.myActiveLocker = null; // Tracks the locker the current user is engaging with

// The Universal Anti-Stuck Promise Shield
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

window.notify = (msg, type = "info") => {
    const container = document.getElementById('toast-container');
    if (!container) return; 

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = "ℹ️";
    if (type === 'success') icon = "✓";
    if (type === 'error') icon = "!";
    
    toast.innerHTML = `<span style="font-size:1.5rem;">${icon}</span> <div>${msg}</div>`;
    container.appendChild(toast);
    
    setTimeout(() => toast.classList.add('show'), 100);
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 500);
    }, 4000);

    if ("vibrate" in navigator) {
        if (type === 'error') navigator.vibrate([200, 100, 200]);
        if (type === 'success') navigator.vibrate([50, 50, 100]); 
    }
};

window.toggleLoader = (show, text = "COMMUNICATING...") => {
    const loader = document.getElementById('loading-overlay');
    const lText = document.getElementById('loading-text');
    
    if (lText) {
        lText.innerText = text.toUpperCase();
    }
    
    if (loader) {
        if (show) {
            loader.style.display = 'flex';
        } else {
            loader.style.display = 'none';
        }
    }
};

window.openLightbox = (src) => {
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxContainer = document.getElementById('image-lightbox');
    if(lightboxImg && lightboxContainer) {
        lightboxImg.src = src;
        lightboxContainer.style.display = 'flex';
    }
};

// ==========================================
// 3. AUTHENTICATION MODULE
// ==========================================
const loginBtn = document.getElementById("loginBtn");
if (loginBtn) {
    loginBtn.onclick = async () => {
        const email = document.getElementById("emailField").value.trim();
        const pass = document.getElementById("passwordField").value.trim();
        
        if(!email || !pass) {
            return notify("Please enter your account credentials.", "error");
        }

        toggleLoader(true, "AUTHORIZING USER...");
        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, pass);
            const uid = userCredential.user.uid;
            
            let role = "recipient";
            if (uid === "CzTMNl1oIwefB1t6iuVa6Cg65dD3" || email === "alexismortel12@gmail.com") {
                role = "courier";
            }
            
            localStorage.setItem("userRole", role);
            location.reload();
        } catch (e) {
            toggleLoader(false);
            notify("Access Denied: Invalid Credentials", "error");
        }
    };
}

onAuthStateChanged(auth, (user) => {
    const authOverlay = document.getElementById("auth-overlay");
    const appBody = document.getElementById("app-body");
    const topBar = document.getElementById("top-bar");
    const bottomNav = document.getElementById("mobile-nav");
    const sidebar = document.getElementById("desktop-sidebar");

    if (user) {
        let role = localStorage.getItem("userRole");
        if (!role) {
            if (user.uid === "CzTMNl1oIwefB1t6iuVa6Cg65dD3") {
                role = "courier";
            } else {
                role = "recipient";
            }
            localStorage.setItem("userRole", role);
        }
        window.userRole = role;
        
        if (authOverlay) authOverlay.style.display = "none";
        if (appBody) appBody.style.display = "flex";
        
        // Handle Responsive Nav Visibility
        if (window.innerWidth < 850) {
            if (topBar) topBar.style.display = "flex";
            if (bottomNav) bottomNav.style.display = "flex";
        }
        
        const navCourierDesk = document.getElementById("nav-courier-desk");
        const navRecipientDesk = document.getElementById("nav-recipient-desk");
        const navCourierMob = document.getElementById("nav-courier-mob");
        const navRecipientMob = document.getElementById("nav-recipient-mob");
        
        if (navCourierDesk) navCourierDesk.style.display = window.userRole === "courier" ? "flex" : "none";
        if (navRecipientDesk) navRecipientDesk.style.display = window.userRole === "recipient" ? "flex" : "none";
        if (navCourierMob) navCourierMob.style.display = window.userRole === "courier" ? "flex" : "none";
        if (navRecipientMob) navRecipientMob.style.display = window.userRole === "recipient" ? "flex" : "none";
        
        window.showPane(window.userRole === "courier" ? "c-dashboard" : "r-dashboard");
        
        if (window.innerWidth >= 850) {
            const deskBtns = document.querySelector('.desktop-action-buttons');
            if(deskBtns) deskBtns.style.display = "flex";
        }
        document.querySelectorAll(".desktop-title").forEach(el => el.style.display = "block");

        startGlobalListeners();
    } else {
        if (authOverlay) authOverlay.style.display = "flex";
        if (appBody) appBody.style.display = "none";
        if (topBar) topBar.style.display = "none";
        if (bottomNav) bottomNav.style.display = "none";
        toggleLoader(false);
    }
});

const triggerLogout = () => { signOut(auth).then(() => { localStorage.clear(); location.reload(); }); };
if (document.getElementById("logoutBtnMobile")) document.getElementById("logoutBtnMobile").onclick = triggerLogout;
if (document.getElementById("logoutBtnDesktop")) document.getElementById("logoutBtnDesktop").onclick = triggerLogout;

// ==========================================
// 4. MULTI-NODE SYNC & BATCH RENDERER
// ==========================================

window.clearDropOffForm = () => {
    document.getElementById('rec-name').value = '';
    document.getElementById('rec-email').value = ''; 
    document.getElementById('rec-phone').value = '';
    document.getElementById('cour-name').value = ''; 
    document.getElementById('cour-phone').value = '';
    document.getElementById('f-cam').value = '';
    document.getElementById('preview-img').src = '';
    document.getElementById('preview-img').style.display = 'none';
    document.getElementById('preview-wrapper').style.display = 'none';
    document.getElementById('amount-due').value = '0.00'; 
    window.setPayment('Prepaid');
    window.backToStep1(); 
};

function startGlobalListeners() {
    const userUID = auth.currentUser.uid;

    // Sync Wallet
    onValue(ref(db, `user_wallets/${userUID}`), (snap) => {
        const val = snap.val();
        if (val === null) {
            walletBal = 100.00;
            set(ref(db, `user_wallets/${userUID}`), 100.00);
        } else {
            walletBal = parseFloat(val);
        }
        const balUI = document.getElementById('wallet-bal');
        if (balUI) balUI.innerText = walletBal.toFixed(2);
    });

    // Sync Revenue
    onValue(ref(db, "system_stats/total_revenue"), (snap) => {
        const rev = parseFloat(snap.val()) || 0;
        const el = document.getElementById('total-rev');
        if(el) el.innerText = rev.toFixed(2);
    });

    // HARDWARE STATE WATCHDOG
    onValue(ref(db, "system_control"), (snapshot) => {
        const data = snapshot.val();
        if (!data) return;

        [1, 2].forEach(num => {
            const lockerNode = data[`locker_${num}`];
            if(!lockerNode) return;

            const card = document.getElementById(`grid-l${num}`);
            const statusLabel = document.getElementById(`status-l${num}`);
            const weightBadge = document.getElementById(`weight-l${num}`);
            const overlay = document.getElementById('opening-overlay');

            if (card && statusLabel) {
                if (weightBadge) {
                    weightBadge.innerText = `${Math.round(lockerNode.weight_status || 0)}g`;
                }

                card.className = "locker-node";
                document.body.classList.remove("alarm-active");

                if (lockerNode.rejection_state === true) {
                    card.classList.add("locker-return");
                    statusLabel.innerText = "REJECTED - AWAITING RETRIEVAL";
                }
                else if (lockerNode.state === "DEPOSIT_BREACH") {
                    card.classList.add("locker-breach");
                    statusLabel.innerText = "SECURITY BREACH";
                    document.body.classList.add("alarm-active");
                    
                    if (window.myActiveLocker == num && overlay) {
                        overlay.setAttribute('data-locker', num);
                        overlay.style.display = 'flex';
                        document.getElementById('deposit-instructions').innerHTML = "<span style='color: var(--danger-red); font-weight: 900; font-size: 1.5rem;'>⚠️ BREACH DETECTED ⚠️</span><br>Parcel was removed before securing. Return it immediately!";
                        document.getElementById('weight-confirm-icon').innerText = "🚨";
                        document.getElementById('weight-confirm-icon').style.display = 'block';
                    }
                }
                else if (lockerNode.state === "OCCUPIED" && lockerNode.lock_command === "LOCKED" && lockerNode.door_state === "CLOSED") {
                    card.classList.add("occupied");
                    statusLabel.innerText = "SECURED";
                    
                    if (overlay && overlay.getAttribute('data-locker') == num && overlay.style.display === 'flex') {
                        overlay.style.display = 'none';
                        const successOverlay = document.getElementById('deposit-success-overlay');
                        if (successOverlay) successOverlay.style.display = 'flex';
                        
                        window.clearDropOffForm();
                        overlay.setAttribute('data-locker', '');
                        window.myActiveLocker = null;
                    }
                }
                else if (lockerNode.state === "DEPOSIT_PROCESSING" || lockerNode.state === "RETRIEVAL_PROCESSING") {
                    card.classList.add("locker-animating");
                    statusLabel.innerText = "PROCESSING...";
                    
                    if (overlay && overlay.getAttribute('data-locker') == num) {
                        const instText = document.getElementById('deposit-instructions');
                        const confirmIcon = document.getElementById('weight-confirm-icon');
                        
                        if (lockerNode.state === "DEPOSIT_PROCESSING") {
                            if ((lockerNode.weight_status || 0) >= 45) {
                                instText.innerHTML = `Locker 0${num} weight verified.<br>Please close the door securely to lock.`;
                                confirmIcon.innerText = "📦✅";
                                confirmIcon.style.display = 'block';
                            } else {
                                instText.innerHTML = `Locker 0${num} unlocked.<br>Please place the parcel inside.`;
                                confirmIcon.style.display = 'none';
                            }
                        } else {
                            if ((lockerNode.weight_status || 0) < 20) {
                                instText.innerHTML = `Locker 0${num} parcel retrieved.<br>Please close the door securely to clear.`;
                                confirmIcon.innerText = "🚪✅";
                                confirmIcon.style.display = 'block';
                            } else {
                                instText.innerHTML = `Locker 0${num} unlocked.<br>Please retrieve your parcel.`;
                                confirmIcon.style.display = 'none';
                            }
                        }
                    }
                }
                else if (lockerNode.state === "AVAILABLE") {
                    card.classList.add("available");
                    statusLabel.innerText = "AVAILABLE";
                    
                    if (overlay && overlay.getAttribute('data-locker') == num && overlay.style.display === 'flex') {
                        overlay.style.display = 'none';
                        notify("Hardware Secured & Cleared.", "success");
                        overlay.setAttribute('data-locker', '');
                        window.myActiveLocker = null; 
                        window.showPane(window.userRole === "courier" ? "c-dashboard" : "r-dashboard");
                    }
                }
                
                lastOccupiedState[num] = (lockerNode.state === "OCCUPIED");
            }
        });
        window.systemInit = true;
    }); // Safely closing the system_control listener

    // ========================================================
    // FAN-OUT BATCH RENDERER (Safely scoped inside startGlobalListeners)
    // ========================================================
    const fetchAndRenderParcels = () => {
        let pendingActiveHTML = "";
        let pendingRejectHTML = "";
        let courierHistHTML = "";
        let recActiveHTML = "";
        let recHistHTML = "";

        const processNode = (snapshot, nodeType) => {
            snapshot.forEach((child) => {
                const p = child.val();
                const id = child.key;
                if (id === "init_node") return; 

                // SECURITY CHECK: If recipient, hide parcels meant for other accounts
                if (window.userRole === "recipient" && p.target_account_email) {
                    if (p.target_account_email !== auth.currentUser.email) {
                        return; // Skip this parcel entirely, it belongs to someone else
                    }
                }

                const photos = p.security_photos || {};
                const phoneStaged = p.proof_of_parcel_url || (photos.app_staged_photo) || p.photo || ''; 
                
                const dropoffSnap = p.hardware_snap_deposit_url || (photos.cam_dropoff_snap && photos.cam_dropoff_snap !== "EMPTY" ? photos.cam_dropoff_snap : '');
                const retrievalSnap = p.hardware_snap_retrieval_url || (photos.cam_retrieval_snap && photos.cam_retrieval_snap !== "EMPTY" ? photos.cam_retrieval_snap : '');
                const returnSnap = p.hardware_snap_return_url || (photos.cam_rejection_snap && photos.cam_rejection_snap !== "EMPTY" ? photos.cam_rejection_snap : '');

                let mainDisplayImg = phoneStaged || "https://via.placeholder.com/400x400?text=No+Image";
                let displayBadge = "PROOF OF PARCEL";
                let hardwareLinkHtml = "";

                let activeHwSnap = "";
                let hwText = "";
                
                if (returnSnap) { activeHwSnap = returnSnap; hwText = "📷 View ESP32 Hardware Snap (Returned)"; }
                else if (retrievalSnap) { activeHwSnap = retrievalSnap; hwText = "📷 View ESP32 Hardware Snap (Retrieved)"; }
                else if (dropoffSnap) { activeHwSnap = dropoffSnap; hwText = "📷 View ESP32 Hardware Snap (Secured)"; }

                if (activeHwSnap) {
                    hardwareLinkHtml = `
                        <button class="btn-ghost" style="width:100%; padding: 15px; margin-top: 15px; font-size:0.85rem; border-radius:12px; border-color: var(--primary-cyan); color: var(--primary-cyan);" onclick="window.openLightbox('${activeHwSnap}')">
                            ${hwText}
                        </button>
                    `;
                }

                let galleryHtml = `
                    <div class="feed-image-wrapper" onclick="window.openLightbox('${mainDisplayImg}')" style="margin-bottom: 0; cursor: zoom-in;">
                        <div class="image-badge">${displayBadge}</div>
                        <img src="${mainDisplayImg}" class="evidence-img" style="margin:0;">
                    </div>
                    ${hardwareLinkHtml}
                `;

                let lckStr = p.locker_id ? p.locker_id.split('_')[1] : p.locker;
                const safeLockNum = parseInt(lckStr) || 1; 
                const safeId = id.replace(/['"]/g, '');
                
                let receiverStr = (p.receiver_id || p.receiver || "Unknown").replace(/['"]/g, '');
                let amountStr = (p.transaction_amount || p.amount || "0.00").toString().replace(/[^0-9.]/g, '');
                let statusStr = (p.status || "").replace(/_/g, ' ');
                let timestampStr = p.timestamp_created || p.timestamp || "No Date";
                
                const safePayStatus = (p.payment_type || p.payment_status || 'PREPAID').replace(/['"]/g, '');
                const safeToken = (p.qr_code_token || p.token || '').replace(/[^a-zA-Z0-9_-]/g, '');

                const activityHtml = `
                    <div class="feed-card">
                        <div class="feed-header">
                            <div class="feed-user-info">
                                <div class="feed-avatar">L${safeLockNum}</div>
                                <div>
                                    <span class="feed-name">${receiverStr}</span> 
                                    <span class="feed-sub">Amount: ₱${amountStr}</span>
                                </div>
                            </div>
                            <span class="status-tag">${statusStr}</span>
                        </div>
                        
                        ${galleryHtml}
                        
                        <div class="feed-footer">
                            <span class="timestamp">${timestampStr} | ID: ${safeId.substring(0,8).toUpperCase()}</span>
                        </div>
                    </div>`;

                if (window.userRole === "courier") {
                    if (nodeType === "history") {
                        courierHistHTML += activityHtml;
                    } else if (nodeType === "rejected") {
                        const safeReason = (p.rejection_reason || 'Recipient refused delivery.').replace(/[\r\n"']/g, ' ');
                        
                        pendingRejectHTML += `
                            <div class="feed-card" style="border: 1px solid var(--danger-red);">
                                <div class="feed-header">
                                    <div class="feed-user-info">
                                        <div class="feed-avatar danger">L${safeLockNum}</div>
                                        <div>
                                            <span class="feed-name">${receiverStr}</span> 
                                            <span class="feed-sub" style="color: var(--danger-red); font-weight: bold;">REJECTED RETURN</span>
                                        </div>
                                    </div>
                                </div>
                                ${galleryHtml}
                                <div class="feed-footer">
                                    <button class="btn btn-danger" onclick="window.openRejectionOverlay('${safeId}', ${safeLockNum}, '${safeReason}', '${mainDisplayImg}', '${activeHwSnap}')">Review Rejection & Retrieve</button>
                                </div>
                            </div>`;
                    } else if (nodeType === "active") {
                        pendingActiveHTML += activityHtml;
                    }
                } else if (window.userRole === "recipient") {
                    if (nodeType === "history") {
                        recHistHTML += activityHtml;
                    }
                    else if (nodeType === "active") {
                        if (p.status.includes("AWAITING_CONFIRMATION") || p.status.includes("AWAITING_RECIPIENT_ACTION")) {
                            recActiveHTML += `
                                <div class="feed-card" style="border: 1px solid var(--warning-gold);">
                                    <div class="feed-header">
                                        <div class="feed-user-info">
                                            <div class="feed-avatar" style="background: var(--warning-gold); color: #000;">?</div>
                                            <div>
                                                <span class="feed-name">Delivery Arrived</span> 
                                                <span class="feed-sub">Awaiting your approval</span>
                                            </div>
                                        </div>
                                    </div>
                                    ${galleryHtml}
                                    <div class="feed-footer" style="flex-direction: row; margin-top: 15px;">
                                        <button class="btn btn-success" style="flex:1; padding: 15px;" onclick="window.vfy('${safeId}', true, '${safePayStatus}', '${amountStr}', ${safeLockNum})">Accept</button>
                                        <button class="btn btn-danger" style="flex:1; background: transparent; padding: 15px;" onclick="window.vfy('${safeId}', false, '', '0', ${safeLockNum})">Reject</button>
                                    </div>
                                </div>`;
                        } else if (p.status === "VERIFIED_UNPAID") {
                            recActiveHTML += `
                            <div class="wallet-card" style="border-color: var(--danger-red); background: rgba(255,0,60,0.05);">
                                <h3 style="color: var(--danger-red); font-family: monospace; margin-bottom: 10px;">FUNDS REQUIRED</h3>
                                <p style="font-size: 3.5rem; color: #fff; font-weight: 900; margin-bottom: 20px;">₱${amountStr}</p>
                                <button class="btn btn-danger" onclick="window.payWallet('${safeId}', '${amountStr}')">Pay via E-Wallet</button>
                            </div>`;
                        } else if (p.status.includes("READY_TO_SCAN")) {
                            recActiveHTML += `
                                <div class="wallet-card" style="border-color: var(--primary-cyan); text-align: center;">
                                    <div style="font-size: 4rem; margin-bottom: 10px; filter: drop-shadow(0 0 20px var(--primary-cyan));">📲</div>
                                    <h3 style="color: var(--primary-cyan); margin-bottom: 15px;">SYSTEM SECURED: L-0${safeLockNum}</h3>
                                    <p style="color: var(--text-secondary); margin-bottom: 25px;">Please stand directly in front of the locker to extract.</p>
                                    <button class="btn btn-primary" onclick="window.triggerReadyToScan(${safeLockNum}, '${safeId}', '${safeToken}')">Scan Hardware QR</button>
                                </div>`;
                        }
                    }
                }
            });
        };

        onValue(ref(db, "active_parcels"), (snap) => {
            recActiveHTML = ""; pendingActiveHTML = ""; 
            processNode(snap, "active");
            renderToDOM();
        });

        onValue(ref(db, "rejected_parcels"), (snap) => {
            pendingRejectHTML = "";
            processNode(snap, "rejected");
            renderToDOM();
        });

        onValue(ref(db, "transaction_history"), (snap) => {
            recHistHTML = ""; courierHistHTML = "";
            processNode(snap, "history");
            renderToDOM();
        });

        function renderToDOM() {
            const courierList = document.getElementById("pending-list");
            const recList = document.getElementById("recipient-content");
            const courierHist = document.getElementById("courier-past-list");
            const recHist = document.getElementById("history-content");
            
            if (courierList) courierList.innerHTML = pendingRejectHTML + pendingActiveHTML; 
            if (recList) recList.innerHTML = recActiveHTML;
            if (courierHist) courierHist.innerHTML = courierHistHTML;
            if (recHist) recHist.innerHTML = recHistHTML;
            
            toggleLoader(false); 
        }
    };
    
    // Call the renderer inside the Global Listeners Initialization
    fetchAndRenderParcels();
}

// ==========================================
// 5. PHASE 1: COURIER OPERATIONS
// ==========================================
window.setPayment = (type) => {
    selPayment = type;
    document.getElementById('btn-pre').classList.remove('active');
    document.getElementById('btn-pay').classList.remove('active');
    if(type === 'Prepaid') document.getElementById('btn-pre').classList.add('active');
    else document.getElementById('btn-pay').classList.add('active');
};

window.previewPhoto = (input) => {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = (e) => { 
            const img = document.getElementById("preview-img"); 
            const wrapper = document.getElementById("preview-wrapper");
            if(img && wrapper) { 
                img.src = e.target.result; 
                wrapper.style.display = "block";
                img.style.display = "block"; 
            } 
        };
        reader.readAsDataURL(input.files[0]);
    }
};

window.proceedToGrid = () => {
    const recName = document.getElementById("rec-name").value.trim();
    const recEmail = document.getElementById("rec-email").value.trim().toLowerCase(); 
    const recPhone = document.getElementById("rec-phone").value.trim();
    const courName = document.getElementById("cour-name").value.trim();
    const courPhone = document.getElementById("cour-phone").value.trim();
    const amountDue = document.getElementById("amount-due").value.trim();
    const fCam = document.getElementById("f-cam");

    if (amountDue === "" || parseFloat(amountDue) < 0) return notify("Please enter a valid amount (0 or more).", "error");
    if (!recName) return notify("Recipient Name is required.", "error");
    
    // STRICT VALIDATION: Ensure Courier is typing a registered test account
    if (recEmail !== "alexis_recipient1@gmail.com" && recEmail !== "alexis_recipient2@gmail.com") {
        return notify("Invalid user account. Please enter a valid prototype recipient.", "error");
    }

    if (!recPhone) return notify("Recipient Contact Number is required.", "error");
    if (!courName) return notify("Courier Name is required.", "error");
    if (!courPhone) return notify("Courier Contact Details are required.", "error");
    if (!fCam || !fCam.files || fCam.files.length === 0) return notify("Photo Evidence of the parcel is REQUIRED.", "error");

    document.getElementById("drop-step-1").style.display = "none";
    document.getElementById("drop-step-2").style.display = "flex";
    window.scrollTo(0,0); 
};

window.backToStep1 = () => {
    document.getElementById("drop-step-1").style.display = "block";
    document.getElementById("drop-step-2").style.display = "none";
};

window.selectLocker = async (num) => {
    if (lastOccupiedState[num]) return notify(`Locker 0${num} is currently in use!`, "error");
    const fCam = document.getElementById("f-cam");
    if (!fCam || !fCam.files[0]) return notify("Photo Evidence Required", "error");
    
    toggleLoader(true, "CONNECTING TO HARDWARE...");
    window.myActiveLocker = num; 
    
    try {
        const sPath = sRef(storage, `parcels/${Date.now()}`);
        const uploadSnap = await uploadBytes(sPath, fCam.files[0]);
        const photoLink = await getDownloadURL(uploadSnap.ref);

        const newTxnRef = push(ref(db, "active_parcels"));
        const txnId = newTxnRef.key; 
        
        const amt = parseFloat(document.getElementById('amount-due').value || 0).toFixed(2);
        const secureToken = Math.random().toString(36).substring(2, 10).toUpperCase();
        
        // Guaranteed safe due to proceedToGrid validation block
        const targetEmail = document.getElementById('rec-email').value.trim().toLowerCase();

        await set(newTxnRef, {
            locker_id: `locker_${num}`,
            target_account_email: targetEmail, 
            sender_id: document.getElementById('cour-name').value.trim(),
            receiver_id: document.getElementById('rec-name').value.trim(),
            proof_of_parcel_url: photoLink,
            transaction_amount: amt,
            payment_type: selPayment === 'Prepaid' ? 'PREPAID' : 'PAY_ON_PICKUP',
            qr_code_token: secureToken,
            status: "AWAITING_RECIPIENT_ACTION",
            timestamp_created: new Date().toISOString()
        });

        await delay(400); 
        await update(ref(db, `system_control/locker_${num}`), { 
            lock_command: "UNLOCKED",
            camera_command: "CAPTURE_DEPOSIT", 
            current_txn_id: txnId,
            target_db_node: "active_parcels", 
            current_action: "dropoff",
            rejection_state: false, 
            qr_validated: false, 
            courier_return_auth: false
        });

        const overlay = document.getElementById('opening-overlay');
        if (overlay) { 
            document.getElementById('deposit-instructions').innerHTML = `Locker 0${num} hardware activating...`;
            document.getElementById('weight-confirm-icon').style.display = 'none';
            document.getElementById('weight-confirm-icon').innerText = "📦"; 
            overlay.setAttribute('data-locker', num); 
            overlay.style.display = 'flex'; 
        }
    } catch (err) { 
        notify("System Sync Failed", "error"); 
        window.myActiveLocker = null;
        toggleLoader(false);
    }
};

// ==========================================
// 6. PHASE 2 & 3: RECIPIENT OPS & REJECTION
// ==========================================
window.vfy = async (id, isMine, payStatus, amountStr, lockerNum) => {
    if (!isMine) {
        let reason = prompt("Please provide a reason for rejecting this delivery:");
        if(reason === null) return; 
        if(reason.trim() === "") reason = "Recipient refused delivery.";

        toggleLoader(true, "PROCESSING REJECTION...");
        try {
            const snap = await get(ref(db, `active_parcels/${id}`));
            const parcelData = snap.val();
            parcelData.status = "REJECTED_AWAITING_COURIER_RETURN";
            parcelData.timestamp_rejected = new Date().toISOString();
            parcelData.rejection_reason = reason;
            
            const updates = {};
            updates[`active_parcels/${id}`] = null;
            updates[`rejected_parcels/${id}`] = parcelData;
            updates[`system_control/locker_${lockerNum}/rejection_state`] = true;
            updates[`system_control/locker_${lockerNum}/lock_command`] = "LOCKED";
            
            await update(ref(db), updates);
            notify("Parcel Rejected. Courier Alerted.", "error");
        } catch(e) {
            notify("Verification Error.", "error");
        } finally {
            toggleLoader(false);
        }
        return;
    }

    toggleLoader(true, "PROCESSING...");
    try {
        const amount = parseFloat(amountStr) || 0;
        if (payStatus === 'PAY_ON_PICKUP' && amount > 0) {
            await update(ref(db, `active_parcels/${id}`), { status: "VERIFIED_UNPAID" });
            notify("Identity Verified. Balance must be cleared.", "success");
        } else {
            await update(ref(db, `active_parcels/${id}`), { status: "READY_TO_SCAN" });
            notify("Identity Verified. Proceed to scanner.", "success");
        }
    } catch(e) {
        notify("Verification Error.", "error");
    } finally {
        toggleLoader(false);
    }
};

window.openRejectionOverlay = (txnId, lockerNum, reason, proofImg, hwImg) => {
    document.getElementById('rejection-reason-text').innerText = reason || "Recipient refused delivery.";
    document.getElementById('reject-proof-img').src = proofImg;

    const hwBtn = document.getElementById('reject-hw-btn');
    
    if (hwImg && hwImg !== "EMPTY" && hwImg !== "undefined") {
        hwBtn.style.display = "block";
        hwBtn.onclick = () => window.openLightbox(hwImg);
    } else {
        hwBtn.style.display = "none";
    }

    const unlockBtn = document.getElementById('unlock-reject-btn');
    unlockBtn.onclick = () => {
        document.getElementById('rejection-overlay').style.display = 'none';
        window.courierRetrieveRejected(txnId, lockerNum);
    };

    document.getElementById('rejection-overlay').style.display = 'flex';
};

window.courierRetrieveRejected = async (txnId, lockerNum) => {
    toggleLoader(true, "AUTHORIZING RETURN...");
    window.myActiveLocker = lockerNum;
    try {
        const snap = await get(ref(db, `rejected_parcels/${txnId}`));
        const parcelData = snap.val();
        parcelData.status = "RETURNED_TO_SENDER";
        parcelData.timestamp_returned = new Date().toISOString();
        
        const updates = {};
        updates[`rejected_parcels/${txnId}`] = null;
        updates[`transaction_history/${txnId}`] = parcelData;
        await update(ref(db), updates);

        await delay(400); 
        await update(ref(db, `system_control/locker_${lockerNum}`), { 
            courier_return_auth: true,
            lock_command: "UNLOCKED",
            camera_command: "CAPTURE_RETURN",
            current_txn_id: txnId,
            target_db_node: "transaction_history", 
            current_action: "rejection",
            rejection_state: false, 
            qr_validated: false 
        });
        
        const overlay = document.getElementById('opening-overlay');
        if (overlay) { 
            document.getElementById('deposit-instructions').innerHTML = `Locker 0${lockerNum} hardware activating...`;
            document.getElementById('weight-confirm-icon').style.display = 'none';
            document.getElementById('weight-confirm-icon').innerText = "📦"; 
            overlay.setAttribute('data-locker', lockerNum); 
            overlay.style.display = 'flex'; 
        }
    } catch(e) { 
        notify("System Sync Error.", "error"); 
        window.myActiveLocker = null;
        toggleLoader(false);
    } 
};

// ==========================================
// 7. NEW FEATURE: E-WALLET TOP UP LOGIC
// ==========================================
window.processTopUp = async () => {
    const amountInput = document.getElementById('topup-amount').value;
    const amount = parseFloat(amountInput);
    const method = document.getElementById('topup-method').value;

    if (!amount || amount <= 0) {
        return notify("Please enter a valid Top-Up amount.", "error");
    }

    document.getElementById('topup-overlay').style.display = 'none';
    
    // Simulate connecting to external Payment Gateway (GCash/Maya/PayPal)
    toggleLoader(true, `CONNECTING TO ${method.toUpperCase()}...`);
    await delay(1800); 
    
    toggleLoader(true, "AUTHORIZING FUNDS...");
    try {
        await delay(1000); 
        const userUID = auth.currentUser.uid;
        const newBal = walletBal + amount; 
        
        await set(ref(db, `user_wallets/${userUID}`), newBal);
        
        // Reset form for next use
        document.getElementById('topup-amount').value = '100.00';
        
        notify(`Successfully deposited ₱${amount.toFixed(2)} via ${method}`, "success");
    } catch(e) {
        notify("Top-Up Gateway Error.", "error");
    } finally {
        toggleLoader(false);
    }
};

window.payWallet = async (id, costStr) => {
    const cost = parseFloat(costStr) || 0;
    if (walletBal >= cost) {
        toggleLoader(true, "AUTHORIZING PAYMENT...");
        try {
            await delay(800); 
            const userUID = auth.currentUser.uid;
            const newBal = walletBal - cost;
            await set(ref(db, `user_wallets/${userUID}`), newBal);
            await update(ref(db, `active_parcels/${id}`), { payment_type: 'PREPAID', status: 'READY_TO_SCAN' });
            await runTransaction(ref(db, "system_stats/total_revenue"), (c) => (parseFloat(c) || 0) + cost);
            
            document.getElementById('inv-id').innerText = id.substring(1, 8).toUpperCase();
            document.getElementById('inv-amount').innerText = `₱${cost.toFixed(2)}`;
            document.getElementById('invoice-overlay').style.display = 'flex';
            notify("Payment Processed.", "success");
        } catch (e) { 
            notify("Payment Failed", "error"); 
        } finally {
            toggleLoader(false);
        }
    } else { 
        notify("Insufficient Wallet Balance. Please Top Up.", "error");
        document.getElementById('topup-overlay').style.display = 'flex'; 
    }
};

window.closeInvoice = () => document.getElementById('invoice-overlay').style.display = 'none';

window.triggerReadyToScan = async (lockerNum, txnId, token) => {
    toggleLoader(true, "ACTIVATING HARDWARE...");
    window.myActiveLocker = lockerNum;
    try {
        await update(ref(db, `system_control/locker_${lockerNum}`), { active_token: token, ready_to_scan: true });
        window.openCameraScanner(token, lockerNum, txnId);
        notify("Hardware linked.", "success");
    } catch(e) {
        notify("Link Failed.", "error");
        window.myActiveLocker = null;
    } finally {
        toggleLoader(false);
    }
};

// ==========================================
// 8. PHASE 7: RETRIEVAL SCANNER
// ==========================================
window.openCameraScanner = (tokenToMatch, lockerNum, txnId) => {
    currentRetrievingLocker = lockerNum;
    expectedRetrievalToken = tokenToMatch;
    currentActiveTxnId = txnId;
    
    let camOverlay = document.getElementById('camera-overlay');
    if (camOverlay) camOverlay.style.display = 'flex';

    if (!html5QrCode) {
        html5QrCode = new Html5Qrcode("qr-reader");
    }

    html5QrCode.start(
        { facingMode: "environment" }, 
        { fps: 15, qrbox: { width: 250, height: 250 } },
        onScanSuccess, () => {}
    ).catch(() => {
        window.stopCameraScanner();
        notify("Camera access blocked. Ensure HTTPS.", "error");
    });
};

window.stopCameraScanner = () => {
    if (html5QrCode && html5QrCode.isScanning) {
        html5QrCode.stop().then(() => html5QrCode.clear());
    }
    const camOverlay = document.getElementById('camera-overlay');
    if (camOverlay) camOverlay.style.display = 'none';
};

async function onScanSuccess(decodedText) {
    if (decodedText === expectedRetrievalToken) {
        window.stopCameraScanner();
        if ("vibrate" in navigator) navigator.vibrate([100, 50, 200]);

        toggleLoader(true, "VALIDATING...");

        try {
            const snap = await get(ref(db, `active_parcels/${currentActiveTxnId}`));
            const parcelData = snap.val();
            parcelData.status = "COMPLETED_RETRIEVED";
            parcelData.timestamp_retrieved = new Date().toISOString();
            
            const updates = {};
            updates[`active_parcels/${currentActiveTxnId}`] = null;
            updates[`transaction_history/${currentActiveTxnId}`] = parcelData;
            await update(ref(db), updates);

            await delay(400); 
            await update(ref(db, `system_control/locker_${currentRetrievingLocker}`), {
                 qr_validated: true,
                 lock_command: "UNLOCKED",
                 camera_command: "CAPTURE_RETRIEVAL",
                 current_txn_id: currentActiveTxnId,
                 target_db_node: "transaction_history", 
                 current_action: "retrieval"
            });
            
            const overlay = document.getElementById('opening-overlay');
            if (overlay) { 
                document.getElementById('deposit-instructions').innerHTML = `Locker 0${currentRetrievingLocker} hardware activating...`;
                document.getElementById('weight-confirm-icon').style.display = 'none';
                document.getElementById('weight-confirm-icon').innerText = "📦"; 
                overlay.setAttribute('data-locker', currentRetrievingLocker); 
                overlay.style.display = 'flex'; 
            }
        } catch(e) {
            notify("Unlock Sequence Failed", "error");
            toggleLoader(false);
        }
    } else {
        notify("Invalid QR Code.", "error");
    }
}

// ==========================================
// 9. NAVIGATION & DEV WIPE
// ==========================================
window.showPane = (id) => {
    document.querySelectorAll(".pane").forEach(p => p.style.display = "none");
    const pane = document.getElementById(id);
    if(pane) pane.style.display = "flex"; 
    
    if (id === 'c-drop-off') {
        window.clearDropOffForm(); 
    }
    
    document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
    if (id === 'r-dashboard') { 
        if(document.getElementById('nav-rec-mob')) document.getElementById('nav-rec-mob').classList.add('active');
        if(document.getElementById('nav-rec-desk')) document.getElementById('nav-rec-desk').classList.add('active');
    }
    if (id === 'r-history') {
        if(document.getElementById('nav-his-mob')) document.getElementById('nav-his-mob').classList.add('active');
        if(document.getElementById('nav-his-desk')) document.getElementById('nav-his-desk').classList.add('active');
    }
    if (id === 'c-dashboard') {
        if(document.getElementById('nav-dash-mob')) document.getElementById('nav-dash-mob').classList.add('active');
        if(document.getElementById('nav-dash-desk')) document.getElementById('nav-dash-desk').classList.add('active');
    }
    if (id === 'c-drop-off') {
        if(document.getElementById('nav-drop-mob')) document.getElementById('nav-drop-mob').classList.add('active');
        if(document.getElementById('nav-drop-desk')) document.getElementById('nav-drop-desk').classList.add('active');
    }
    
    window.scrollTo(0,0);
};

window.toggleCourierHistory = () => {
    const el = document.getElementById('courier-history-card');
    if (el) {
        if (el.style.display === 'none') {
            el.style.display = 'flex';
            setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 100);
        } else {
            el.style.display = 'none';
        }
    }
};

const runFormat = async () => {
    if(!confirm("Warning: Proceeding will format the database and clear all current transactions. Continue?")) return;
    toggleLoader(true, "FORMATTING CLOUD...");
    try {
        const safeLocker = { 
            state: "AVAILABLE", lock_command: "LOCKED", is_occupied: false, 
            breach_alarm: false, active_token: "EMPTY", ready_to_scan: false, 
            qr_validated: false, rejection_state: false, courier_return_auth: false, 
            camera_command: "IDLE", target_db_node: "EMPTY", current_txn_id: "EMPTY", current_action: "EMPTY",
            door_state: "CLOSED", weight_status: 0 
        };
        await set(ref(db, "system_control"), { locker_1: safeLocker, locker_2: safeLocker });
        const initNode = { init_node: { status: "SYSTEM_INIT", receiver: "System", timestamp: "2026-03-04" } };
        await set(ref(db, "active_parcels"), initNode);
        await set(ref(db, "rejected_parcels"), initNode);
        await set(ref(db, "transaction_history"), initNode);
        location.reload();
    } catch (e) {
        toggleLoader(false);
        notify("Format Failed", "error");
    }
};

if (document.getElementById("devResetBtnMobile")) document.getElementById("devResetBtnMobile").onclick = runFormat;
if (document.getElementById("devResetBtnDesktop")) document.getElementById("devResetBtnDesktop").onclick = runFormat;