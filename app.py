from flask import Flask, render_template, request, redirect, url_for, session, jsonify
import os
from datetime import datetime
from werkzeug.utils import secure_filename
from dotenv import load_dotenv
import uuid
import subprocess
import cv2

# === Load environment variables ===
load_dotenv()

# === App setup ===
app = Flask(__name__)
app.secret_key = os.getenv("APP_KEY")

UPLOAD_FOLDER = 'static/uploads'
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB limit

# === Import project modules ===
from utils.text_predictor import predict_emotion_from_text
from utils.audio_predictor import predict_emotion_from_audio
from utils.face_predictor import (
    
    predict_emotion_from_face,
    predict_emotion_from_base64
)
from auth_manager import (
    send_otp_email, generate_otp, signup_user, login_user,
    send_otp_and_store, reset_password_with_otp, logout_user
)

# === ROUTES ===

@app.route('/')
def index():
    return render_template('index.html')


# ===============================
# LOGIN
# ===============================
@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        # Detect if request is JSON (AJAX) or Form
        if request.is_json:
            data = request.get_json()
            identifier = data.get('identifier', '').strip()
            password = data.get('password', '').strip()
            provider = data.get('provider', 'email')
        else:
            identifier = request.form.get('identifier', '').strip()
            password = request.form.get('password', '').strip()
            provider = request.form.get('provider', 'email')

        success, msg = login_user(identifier=identifier, password=password, provider=provider)

        if request.is_json:
            if success:
                session['username'] = identifier
                return jsonify({'success': True, 'message': 'Login successful'})
            return jsonify({'success': False, 'message': msg}), 401

        # Fallback: normal form
        if success:
            session['username'] = identifier
            return redirect(url_for('home'))
        return render_template('login.html', error=msg)

    return render_template('login.html')


@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        email = request.form.get('email') or session.get('otp_email')
        phone = request.form.get('phone', '').strip()
        password = request.form.get('password', '').strip()
        provider = request.form.get('provider', 'email')
        profile_pic = request.files.get('profile_pic')

        profile_path = None
        if profile_pic and profile_pic.filename:
            filename = secure_filename(profile_pic.filename)
            profile_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            profile_pic.save(profile_path)

        success, msg = signup_user(
            username=username,
            email=email,
            phone=phone,
            password=password,
            provider=provider,
            profile_pic_path=profile_path
        )

        if success:
            session['username'] = username
            return redirect(url_for('home'))
        return render_template('signup.html', error=msg)

    return render_template('signup.html')


@app.route('/send_email_otp', methods=['POST'])
def send_email_otp():
    email = request.json.get('email', '').strip()
    if not email:
        return jsonify({'error': 'Email required'}), 400

    otp = generate_otp()
    session['email_otp'] = str(otp)
    session['otp_email'] = email
    send_otp_email(email, otp)

    return jsonify({'success': True})


@app.route('/verify_email_otp', methods=['POST'])
def verify_email_otp():
    data = request.json
    entered_otp = data.get('otp', '').strip()
    email = data.get('email', '').strip()

    if not email or not entered_otp:
        return jsonify({'success': False, 'error': 'Missing email or OTP'}), 400

    if email != session.get('otp_email') or entered_otp != session.get('email_otp'):
        return jsonify({'success': False, 'error': 'Invalid OTP or email mismatch'}), 401

    return jsonify({'success': True})


# ===============================
# RESET PASSWORD
# ===============================
@app.route('/send_reset_otp', methods=['POST'])
def send_reset_otp():
    data = request.get_json()
    username = data.get('identifier', '').strip()
    success, msg = send_otp_and_store(username)
    return jsonify({'success': success, 'message': msg})


@app.route('/reset_password', methods=['POST'])
def reset_password():
    data = request.get_json()
    username = data.get('identifier', '').strip()
    otp = data.get('otp', '').strip()
    new_password = data.get('new_password', '').strip()

    success, msg = reset_password_with_otp(username, otp, new_password)
    return jsonify({'success': success, 'message': msg})


@app.route('/home')
def home():
    if 'username' not in session:
        return redirect(url_for('login'))
    return render_template('home.html', username=session['username'])


# === TEXT EMOTION DETECTION ===

@app.route('/text')
def text_detector():
    if 'username' not in session:
        return redirect(url_for('login'))
    return render_template('text_detector.html')


@app.route('/detect_text', methods=['POST'])
def detect_text():
    if 'username' not in session:
        return redirect(url_for('login'))

    text = request.form.get('text', '').strip()
    uploaded_file = request.files.get('file')

    # If no text but a .txt file is uploaded, read its content
    if not text and uploaded_file and uploaded_file.filename.endswith('.txt'):
        try:
            text = uploaded_file.read().decode('utf-8').strip()
        except Exception:
            return render_template('text_detector.html', error="Failed to read uploaded file.")

    if not text:
        return render_template('text_detector.html', error="Please enter text or upload a .txt file.")

    try:
        top_emotion, confidence, emotion_probs = predict_emotion_from_text(text)

        # ✅ Insert into emotions table only if text is unique
        from db import insert_emotion_if_unique
        insert_emotion_if_unique(text, top_emotion)

        labels = list(emotion_probs.index)
        probabilities = list(emotion_probs['Probability'].fillna(0).astype(float))

        return render_template('text_detector.html', emotion_result={
            'top_emotion': top_emotion,
            'confidence': round(confidence, 2),
            'labels': labels,
            'probabilities': probabilities
        })

    except Exception as e:
        return render_template('text_detector.html', error=f"Error: {str(e)}")




@app.route("/demo_detect_text", methods=["POST"])
def demo_detect_text():
    try:
        data = request.get_json()
        text = data.get("text", "").strip()

        if not text:
            return jsonify({"success": False, "error": "No text provided"}), 400

        # Get prediction (3 values returned)
        top_emotion, confidence, prob_df = predict_emotion_from_text(text)

        # Convert DataFrame to dict for JSON
        probs_dict = prob_df['Probability'].to_dict()

        return jsonify({
            "success": True,
            "emotion": top_emotion,
            "confidence": f"{confidence}%",
            "probabilities": probs_dict
        })

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500




# === AUDIO EMOTION DETECTION ===

@app.route('/audio')
def audio_detector():
    if 'username' not in session:
        return redirect(url_for('login'))
    return render_template('audio_detector.html')


@app.route('/detect_audio', methods=['POST'])
def detect_audio():
    if 'username' not in session:
        return redirect(url_for('login'))

    file = request.files.get('audio')
    if not file:
        return render_template('audio_detector.html', emotion_result="No audio file provided.")

    filename = secure_filename(file.filename)
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    file.save(filepath)

    emotion = predict_emotion_from_audio(filepath)
    return render_template('audio_detector.html', emotion_result=f"Audio Emotion: {emotion}")


@app.route('/record_audio', methods=['POST'])
def record_audio():
    if 'username' not in session:
        return jsonify({'error': 'Not logged in'}), 401

    audio_file = request.files.get('audio_blob')
    if not audio_file:
        return jsonify({'error': 'No audio received'}), 400

    raw_filename = f"recording_{uuid.uuid4().hex}.webm"
    raw_path = os.path.join(app.config['UPLOAD_FOLDER'], raw_filename)
    audio_file.save(raw_path)

    wav_filename = raw_filename.replace(".webm", ".wav")
    wav_path = os.path.join(app.config['UPLOAD_FOLDER'], wav_filename)

    try:
        subprocess.run(['ffmpeg', '-i', raw_path, wav_path], check=True)
    except subprocess.CalledProcessError:
        return jsonify({'error': 'Failed to convert audio to WAV'}), 500

    top_emotion, confidence, _ = predict_emotion_from_audio(wav_path)

    return jsonify({
        'success': True,
        'emotion': top_emotion,
        'confidence': round(confidence * 100, 2)
    })


# === FACE EMOTION DETECTION ===

@app.route('/face')
def face_detector():
    if 'username' not in session:
        return redirect(url_for('login'))
    return render_template('face_detector.html')

# === FACE EMOTION DETECTION ===

@app.route('/detect_face', methods=['POST'])
def detect_face():
    if 'username' not in session:
        return redirect(url_for('login'))

    file = request.files.get('image')
    if not file:
        return render_template('face_detector.html', error="No image uploaded.")

    try:
        filename = secure_filename(file.filename)
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(filepath)

        image = cv2.imread(filepath)
        top_emotion, confidence, emotion_probs = predict_emotion_from_face(image)

        if not emotion_probs:
            return render_template('face_detector.html', error="No face detected or failed to detect emotions.")

        labels = list(emotion_probs.keys())
        probabilities = list(emotion_probs.values())

        return render_template('face_detector.html', emotion_result={
            'top_emotion': top_emotion,
            'confidence': round(confidence * 100, 2),
            'labels': labels,
            'probabilities': probabilities
        })

    except Exception as e:
        return render_template('face_detector.html', error=f"Error processing image: {str(e)}")




@app.route('/webcam_face_live', methods=['POST'])
def webcam_face_live():
    if 'username' not in session:
        return jsonify({'success': False, 'error': 'Not logged in'}), 401

    data = request.get_json()
    base64_image = data.get('image', '')
    emotion, confidence, emotions_dict = predict_emotion_from_base64(base64_image)

    return jsonify({
        'success': True,
        'emotion': emotion,
        'confidence': round(confidence * 100, 2),
        'probabilities': emotions_dict
    })

@app.route('/about')
def about():
    return render_template('about.html')


@app.route('/logout')
def logout():
    username = session.get('username')
    if username:
        logout_user(username)
    session.clear()
    return redirect(url_for('index'))


@app.errorhandler(500)
def server_error(e):
    return render_template('500.html', error=str(e)), 500


if __name__ == '__main__':
    app.run(debug=True)
