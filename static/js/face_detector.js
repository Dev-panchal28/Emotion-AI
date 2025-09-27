const video = document.getElementById('video');
const emotionLabel = document.getElementById('emotionLabel');
const emotionBar = document.getElementById('emotionBar');
const emoji = document.getElementById('emoji');
const emotionType = document.getElementById('emotionType');

const uploadCard = document.getElementById('uploadCard');
const webcamCard = document.getElementById('webcamCard');

let stream = null;
let intervalId = null;
let paused = false;

const emojiMap = {
  Happiness: "😊",
  Sadness: "😢",
  Anger: "😠",
  Surprise: "😲",
  Fear: "😨",
  Disgust: "🤢",
  Neutral: "😐"
};

// Switch between upload and webcam
function toggleMethod(method) {
  if (method === 'webcam') {
    uploadCard.classList.remove('active');
    uploadCard.style.display = 'none';

    webcamCard.classList.add('active');
    webcamCard.style.display = 'block';

    startWebcam();
  } else if (method === 'upload') {
    webcamCard.classList.remove('active');
    webcamCard.style.display = 'none';

    uploadCard.classList.add('active');
    uploadCard.style.display = 'block';

    stopWebcam();
  }
}


// Start webcam
async function startWebcam() {
  try {
    console.log("Requesting webcam access...");
    stream = await navigator.mediaDevices.getUserMedia({ video: true });
    video.srcObject = stream;
    paused = false;
    if (!intervalId) {
      console.log("Starting live detection...");
      detectEmotionLive();
    }
  } catch (err) {
    console.error("Webcam access denied or not available:", err);
  }
}


// Stop webcam and clear interval
function stopWebcam() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
  clearInterval(intervalId);
  intervalId = null;
  paused = false;
  video.srcObject = null;
}

// Pause detection
function pauseWebcamDetection() {
  paused = true;
}

// Resume detection
function resumeWebcamDetection() {
  if (stream && paused) {
    paused = false;
  }
}

// Periodic emotion detection
function detectEmotionLive() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  intervalId = setInterval(async () => {
    if (!video.videoWidth || !video.videoHeight || paused) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const base64Image = canvas.toDataURL('image/jpeg');

    try {
      const response = await fetch('/webcam_face_live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64Image })
      });

      const result = await response.json();
      if (result?.success && result.emotion) {
        updateEmotionUI(result.emotion, result.confidence || 0.75);
      }
    } catch (error) {
      console.error('Error detecting emotion:', error);
    }
  }, 1500);
}

function updateEmotionUI(emotion, confidence) {
  emotionLabel.innerText = emotion;
  emotionType.innerText = `${emojiMap[emotion] || "😐"} ${emotion}`;
  emotionBar.style.width = `${Math.min(confidence * 100, 100)}%`;
  emoji.innerText = emojiMap[emotion] || "😐";
}

// Attach global functions for buttons
window.beginWebcamStream = startWebcam; // assign real webcam starter to a new name
window.activateWebcamMode = () => toggleMethod('webcam'); // this is for toggling the card
window.useUpload = () => toggleMethod('upload');
window.stopWebcam = stopWebcam;
window.pauseWebcam = pauseWebcamDetection;
window.resumeWebcam = resumeWebcamDetection;


// Chart rendering for uploaded image
window.addEventListener('DOMContentLoaded', () => {
  const emotionDataScript = document.getElementById('emotion-data');
  const chartCanvas = document.getElementById('emotionChart');

  if (emotionDataScript && chartCanvas) {
    try {
      const { labels, probabilities } = JSON.parse(emotionDataScript.textContent);

      new Chart(chartCanvas, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [{
            label: 'Emotion Probability',
            data: probabilities,
            backgroundColor: [
              '#6c63ff', '#6dd5ed', '#2193b0', '#f093fb', '#ff6a88', '#f5576c', '#20bf6b'
            ],
            borderRadius: 8
          }]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: context => `${(context.raw * 100).toFixed(2)}%`
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              max: 1,
              ticks: {
                callback: value => `${(value * 100).toFixed(0)}%`
              }
            }
          }
        }
      });
    } catch (error) {
      console.error('Failed to render emotion chart:', error);
    }
  }
});
