const express = require("express");
const multer = require("multer");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// --- 1. Startup Janitor ---
// Clears out any left-over files if the Docker container restarts
const clearFolders = () => {
  ["input_images", "output_images"].forEach((folder) => {
    const dir = path.join(__dirname, folder);
    if (fs.existsSync(dir)) {
      fs.readdirSync(dir).forEach((file) => {
        try {
          fs.unlinkSync(path.join(dir, file));
        } catch (err) {
          console.error(`Failed to delete ${file}:`, err);
        }
      });
    } else {
      // Create folders if they don't exist yet
      fs.mkdirSync(dir, { recursive: true });
    }
  });
  console.log("🧹 Janitor: Folders cleared and ready.");
};

clearFolders();

// --- 2. Multer Configuration ---
// Handles the incoming 'multipart/form-data' from the user
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "input_images/");
  },
  filename: (req, file, cb) => {
    // Appends a timestamp to prevent file overwrites
    cb(null, `${Date.now()}_${file.originalname}`);
  },
});
const upload = multer({ storage: storage });

// --- 3. The Background Removal API Route ---
app.post("/remove-bg", upload.single("image"), (req, res) => {
  // Check if an image was actually uploaded
  if (!req.file) {
    return res
      .status(400)
      .json({ error: "No image file provided. Please upload an image." });
  }

  const inputPath = req.file.path;
  const outputPath = `output_images/out_${Date.now()}.png`;

  console.log(`Processing started for: ${inputPath}`);

  // Spawn the Python script with dynamic arguments
  const pythonProcess = spawn("python3", [
    "remove_bg.py",
    inputPath,
    outputPath,
  ]);

  // Optional: Log Python's print statements for debugging in Render logs
  pythonProcess.stdout.on("data", (data) => {
    console.log(`Python: ${data.toString().trim()}`);
  });

  pythonProcess.stderr.on("data", (data) => {
    console.error(`Python Error: ${data.toString().trim()}`);
  });

  // Wait for the Python script to finish
  pythonProcess.on("close", (code) => {
    if (code !== 0) {
      // Clean up the input file if processing fails
      if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      return res.status(500).json({ error: "Failed to process the image." });
    }

    // Send the finished image back to the client
    res.download(outputPath, "subject-isolated.png", (err) => {
      if (err) {
        console.error("Error sending file to client:", err);
        if (!res.headersSent) {
          res
            .status(500)
            .json({ error: "Failed to send the processed image." });
        }
      }

      // --- The Cleanup Phase ---
      // Delete both files immediately after the response is sent
      try {
        if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
        if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        console.log("✅ Cleanup complete: Ephemeral storage cleared.");
      } catch (cleanupErr) {
        console.error("Cleanup error:", cleanupErr);
      }
    });
  });
});

// --- 4. Start Server ---
app.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
});
