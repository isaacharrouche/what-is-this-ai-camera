import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Let's configure higher payload size limit for base64 image data upload
  app.use(express.json({ limit: "25mb" }));

  // Helper to lazily initialize GoogleGenAI.
  // Throws a friendly developer-facing error if the key is missing.
  const getGeminiClient = () => {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY is not configured. Please add your API key via the Settings > Secrets panel in the AI Studio UI.");
    }
    return new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  };

  // API Route for Image Analysis
  app.post("/api/analyze", async (req, res) => {
    try {
      const { image, mimeType } = req.body;

      if (!image) {
        return res.status(400).json({ error: "No image content provided." });
      }

      if (!mimeType) {
        return res.status(400).json({ error: "Missing image MIME type (e.g., image/jpeg)." });
      }

      const client = getGeminiClient();

      const response = await client.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [
          {
            inlineData: {
              data: image,
              mimeType: mimeType,
            },
          },
          "You are a helpful visual identifier. Describe precisely what is shown in this image in exactly 2 to 3 sentences. Be accurate, informative, and engaging."
        ],
      });

      const description = response.text || "Could not identify any detail in the image.";
      res.json({ description });
    } catch (err: any) {
      console.error("Gemini API Error in Server:", err);
      res.status(500).json({
        error: err.message || "An unexpected error occurred while analyzing the image."
      });
    }
  });

  // Integrate Vite dev middleware or serve production static assets
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    // Serve index.html for SPA
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server started in ${process.env.NODE_ENV || 'development'} mode on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start server:", error);
});
