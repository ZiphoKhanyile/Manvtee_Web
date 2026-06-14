/* =============================================
   ManVtee Pictures — adminEnroll.js
   One-time face descriptor capture and storage
   ============================================= */

const db           = window.supabaseClient;
const startCamBtn  = document.getElementById('startCamBtn');
const captureBtn   = document.getElementById('captureBtn');
const enrollVideo  = document.getElementById('enrollVideo');
const enrollStatus = document.getElementById('enrollStatus');
const enrollEmail  = document.getElementById('enrollEmail');
const enrollPass   = document.getElementById('enrollPassword');

const MODELS_URL = 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/weights';

let stream       = null;
let modelsLoaded = false;

startCamBtn.addEventListener('click', async () => {
  const email = enrollEmail.value.trim();
  const pass  = enrollPass.value;

  if (!email || !pass) {
    enrollStatus.textContent = 'Please enter your email and password first.';
    return;
  }

  enrollStatus.textContent = 'Loading face models…';
  startCamBtn.disabled = true;

  if (!modelsLoaded) {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODELS_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODELS_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODELS_URL),
    ]);
    modelsLoaded = true;
  }

  enrollStatus.textContent = 'Starting camera…';

  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    enrollVideo.srcObject = stream;
    enrollVideo.style.display = 'block';
    await new Promise(res => enrollVideo.onloadedmetadata = res);
    enrollStatus.textContent = 'Camera ready. Position your face and click Capture.';
    captureBtn.disabled = false;
  } catch {
    enrollStatus.textContent = 'Camera access denied.';
    startCamBtn.disabled = false;
  }
});

captureBtn.addEventListener('click', async () => {
  captureBtn.disabled = true;
  enrollStatus.textContent = 'Detecting face…';

  const detection = await faceapi
    .detectSingleFace(enrollVideo, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) {
    enrollStatus.textContent = 'No face detected. Make sure your face is visible and try again.';
    captureBtn.disabled = false;
    return;
  }

  enrollStatus.textContent = 'Face captured! Verifying credentials and saving…';

  /* Verify credentials with Supabase Auth */
  const { error: authError } = await db.auth.signInWithPassword({
    email: enrollEmail.value.trim(),
    password: enrollPass.value
  });

  if (authError) {
    enrollStatus.textContent = 'Invalid email or password. Could not save face.';
    captureBtn.disabled = false;
    return;
  }

  /* Save descriptor to admin_users table */
  const descriptor = Array.from(detection.descriptor);

  const { error: updateError } = await db
    .from('admin_users')
    .update({ face_descriptor: descriptor })
    .eq('email', enrollEmail.value.trim());

  if (updateError) {
    enrollStatus.textContent = 'Error saving face: ' + updateError.message;
    captureBtn.disabled = false;
    return;
  }

  /* Stop camera */
  if (stream) { stream.getTracks().forEach(t => t.stop()); }
  enrollVideo.style.display = 'none';

  enrollStatus.textContent = '✓ Face enrolled successfully! You can now use Face ID to log in.';

  /* Sign out so they go through login properly */
  await db.auth.signOut();

  setTimeout(() => { window.location.href = 'adminLogin.html'; }, 2000);
});