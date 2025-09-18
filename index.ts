import {
  S3Client,
  PutObjectCommand,
  HeadBucketCommand,
  ListBucketsCommand,
} from "@aws-sdk/client-s3";
import express from "express";
import multer from "multer";
import cors from "cors";
import * as path from "path";
import * as dotenv from "dotenv";

// Load environment variables
dotenv.config();

// Configuration
interface UploadConfig {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  bucketName: string;
}

class VideoUploader {
  private s3Client: S3Client;
  private bucketName: string;

  constructor(config: UploadConfig) {
    this.bucketName = config.bucketName;

    // Initialize S3 client with IAM user credentials
    this.s3Client = new S3Client({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  /**
   * Test bucket connectivity
   */
  async testBucketAccess(): Promise<boolean> {
    try {
      console.log(`🔍 Testing access to bucket: ${this.bucketName}`);
      const command = new HeadBucketCommand({ Bucket: this.bucketName });
      const data = await this.s3Client.send(command);
      console.log("✅ Bucket access verified: ", data);
      return true;
    } catch (error) {
      console.error("❌ Bucket access failed:", error);
      return false;
    }
  }

  /**
   * Upload a video buffer to S3
   */
  async uploadVideo(
    fileBuffer: Buffer,
    originalFilename: string,
    s3Key?: string
  ): Promise<{ success: boolean; key?: string; error?: string }> {
    try {
      const fileSizeInMB = (fileBuffer.length / (1024 * 1024)).toFixed(2);

      console.log(`📁 File: ${originalFilename}`);
      console.log(`📏 Size: ${fileSizeInMB} MB`);

      // Generate S3 key if not provided
      const key = s3Key || `videos/${Date.now()}-${originalFilename}`;

      // Determine content type based on file extension
      const contentType = this.getContentType(originalFilename);

      console.log(`🚀 Starting upload to s3://${this.bucketName}/${key}`);

      const uploadCommand = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: fileBuffer,
        ContentType: contentType,
        Metadata: {
          "original-filename": originalFilename,
          "upload-timestamp": new Date().toISOString(),
          "file-size": fileBuffer.length.toString(),
        },
      });

      // Upload the file
      const startTime = Date.now();
      const result = await this.s3Client.send(uploadCommand);
      const uploadTime = ((Date.now() - startTime) / 1000).toFixed(2);

      console.log(`✅ Upload completed in ${uploadTime}s`);
      console.log(`🔗 S3 URL: s3://${this.bucketName}/${key}`);

      if (result.ETag) {
        console.log(`🏷️  ETag: ${result.ETag}`);
      }

      return { success: true, key };
    } catch (error) {
      console.error("❌ Upload failed:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  /**
   * Get content type based on file extension
   */
  private getContentType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    const contentTypes: { [key: string]: string } = {
      ".mp4": "video/mp4",
      ".avi": "video/x-msvideo",
      ".mov": "video/quicktime",
      ".wmv": "video/x-ms-wmv",
      ".flv": "video/x-flv",
      ".webm": "video/webm",
      ".mkv": "video/x-matroska",
      ".m4v": "video/x-m4v",
    };

    return contentTypes[ext] || "application/octet-stream";
  }
}

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      "video/mp4",
      "video/x-msvideo",
      "video/quicktime",
      "video/x-ms-wmv",
      "video/x-flv",
      "video/webm",
      "video/x-matroska",
      "video/x-m4v",
    ];

    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only video files are allowed"));
    }
  },
});

// Load configuration from environment variables
const config: UploadConfig = {
  accessKeyId: process.env.AWS_ACCESS_KEY || "",
  secretAccessKey: process.env.AWS_SECRET_KEY || "",
  region: process.env.AWS_REGION || "us-east-1",
  bucketName: process.env.S3_BUCKET_NAME || "sparkreels-dev",
};

// Validate configuration
if (!config.accessKeyId || !config.secretAccessKey) {
  console.error("❌ Missing AWS credentials!");
  console.log("Please set the following environment variables:");
  console.log("  - AWS_ACCESS_KEY");
  console.log("  - AWS_SECRET_KEY");
  console.log("  - AWS_REGION (optional, defaults to us-east-1)");
  console.log("  - S3_BUCKET_NAME (optional, defaults to sparkreels-dev)");
  process.exit(1);
}

// Initialize uploader
const uploader = new VideoUploader(config);

// Create Express app
const app: express.Application = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Test S3 connectivity endpoint
app.get("/test-connection", async (req, res) => {
  try {
    console.log("🔍 Testing S3 connection...");
    const hasAccess = await uploader.testBucketAccess();

    if (hasAccess) {
      res.json({
        success: true,
        message: "S3 connection successful",
        bucket: config.bucketName,
        region: config.region,
      });
    } else {
      res.status(500).json({
        success: false,
        message: "Failed to connect to S3 bucket",
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "S3 connection test failed",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Video upload endpoint
app.post("/upload-video", upload.single("video"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No video file provided",
      });
    }

    console.log(`📹 Received video upload: ${req.file.originalname}`);
    console.log(`📏 Size: ${(req.file.size / (1024 * 1024)).toFixed(2)} MB`);

    // Get custom S3 key from request body (optional)
    const customKey = req.body.s3Key;

    // Upload to S3
    const result = await uploader.uploadVideo(
      req.file.buffer,
      req.file.originalname,
      customKey
    );

    if (result.success) {
      res.json({
        success: true,
        message: "Video uploaded successfully",
        s3Key: result.key,
        originalFilename: req.file.originalname,
        fileSize: req.file.size,
      });
    } else {
      res.status(500).json({
        success: false,
        message: "Upload failed",
        error: result.error,
      });
    }
  } catch (error) {
    console.error("❌ Upload endpoint error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    service: "video-upload-server",
  });
});

// Serve a simple HTML form for testing
app.get("/", (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
        <title>Video Upload Test</title>
        <style>
            body { font-family: Arial, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px; }
            .container { background: #f5f5f5; padding: 30px; border-radius: 10px; }
            .button { background: #007bff; color: white; padding: 10px 20px; border: none; border-radius: 5px; cursor: pointer; }
            .button:hover { background: #0056b3; }
            input[type="file"] { margin: 10px 0; }
            .status { margin-top: 20px; padding: 10px; border-radius: 5px; }
            .success { background: #d4edda; color: #155724; }
            .error { background: #f8d7da; color: #721c24; }
        </style>
    </head>
    <body>
        <div class="container">
            <h1>🎬 Video Upload Test</h1>
            <p>Upload videos to S3 bucket: <strong>${config.bucketName}</strong></p>
            
            <button class="button" onclick="testConnection()">🔍 Test S3 Connection</button>
            
            <h3>Upload Video</h3>
            <form id="uploadForm" enctype="multipart/form-data">
                <input type="file" id="videoFile" name="video" accept="video/*" required>
                <br>
                <input type="text" id="s3Key" name="s3Key" placeholder="Custom S3 key (optional)">
                <br>
                <button type="submit" class="button">📤 Upload Video</button>
            </form>
            
            <div id="status"></div>
        </div>

        <script>
            async function testConnection() {
                const statusDiv = document.getElementById('status');
                statusDiv.innerHTML = '<div class="status">Testing connection...</div>';
                
                try {
                    const response = await fetch('/test-connection');
                    const result = await response.json();
                    
                    if (result.success) {
                        statusDiv.innerHTML = '<div class="status success">✅ S3 connection successful!</div>';
                    } else {
                        statusDiv.innerHTML = '<div class="status error">❌ S3 connection failed: ' + result.message + '</div>';
                    }
                } catch (error) {
                    statusDiv.innerHTML = '<div class="status error">❌ Connection test failed: ' + error.message + '</div>';
                }
            }

            document.getElementById('uploadForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                
                const statusDiv = document.getElementById('status');
                const fileInput = document.getElementById('videoFile');
                const s3KeyInput = document.getElementById('s3Key');
                
                if (!fileInput.files[0]) {
                    statusDiv.innerHTML = '<div class="status error">Please select a video file</div>';
                    return;
                }
                
                const formData = new FormData();
                formData.append('video', fileInput.files[0]);
                if (s3KeyInput.value) {
                    formData.append('s3Key', s3KeyInput.value);
                }
                
                statusDiv.innerHTML = '<div class="status">Uploading...</div>';
                
                try {
                    const response = await fetch('/upload-video', {
                        method: 'POST',
                        body: formData
                    });
                    
                    const result = await response.json();
                    
                    if (result.success) {
                        statusDiv.innerHTML = '<div class="status success">✅ Upload successful!<br>S3 Key: ' + result.s3Key + '</div>';
                    } else {
                        statusDiv.innerHTML = '<div class="status error">❌ Upload failed: ' + result.message + '</div>';
                    }
                } catch (error) {
                    statusDiv.innerHTML = '<div class="status error">❌ Upload failed: ' + error.message + '</div>';
                }
            });
        </script>
    </body>
    </html>
  `);
});

// Start server
async function startServer() {
  try {
    console.log("🚀 AWS S3 Video Upload Server");
    console.log("==============================");
    console.log(`📍 Region: ${config.region}`);
    console.log(`🪣 Bucket: ${config.bucketName}`);
    console.log(`🔑 Access Key: ${config.accessKeyId.substring(0, 8)}...`);
    console.log("");

    // Test bucket access on startup
    const hasAccess = await uploader.testBucketAccess();
    if (!hasAccess) {
      console.error("❌ Cannot start server without S3 bucket access");
      process.exit(1);
    }

    app.listen(PORT, () => {
      console.log(`✅ Server running on http://localhost:${PORT}`);
      console.log(`🌐 Open http://localhost:${PORT} to test video uploads`);
      console.log(
        `🔍 Test S3 connection: http://localhost:${PORT}/test-connection`
      );
    });
  } catch (error) {
    console.error("❌ Server startup failed:", error);
    process.exit(1);
  }
}

// Start the server
if (require.main === module) {
  startServer().catch(console.error);
}

export { VideoUploader, UploadConfig, app };
