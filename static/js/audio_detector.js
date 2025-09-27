document.addEventListener("DOMContentLoaded", () => {
  const micIcon = document.getElementById("micIcon");
  const spinner = document.getElementById("spinner");
  const form = document.getElementById("recordForm");
  const recordingData = document.getElementById("recordingData");

  let mediaRecorder;
  let audioChunks = [];
  let isRecording = false;

  micIcon.addEventListener("click", async () => {
    if (!isRecording) {
      // Start recording
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) audioChunks.push(event.data);
        };

        mediaRecorder.onstop = async () => {
          const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = () => {
            recordingData.value = reader.result;
            spinner.classList.remove("visible");
            spinner.classList.add("hidden");
            form.submit();
          };
          reader.readAsDataURL(audioBlob);
        };

        mediaRecorder.start();
        micIcon.src = "/static/images/mic_off.png";
        spinner.classList.add("visible");
        isRecording = true;
      } catch (err) {
        alert("Microphone access denied or not available.");
      }
    } else {
      // Stop recording
      mediaRecorder.stop();
      micIcon.src = "/static/images/mic_on.png";
      isRecording = false;
    }
  });
});
