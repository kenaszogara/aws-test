# AWS S3 Video Upload Server

A simple Express.js server for testing video uploads to AWS S3 buckets.

## Features

- 🎬 Video file upload to S3 with drag-and-drop web interface
- 🔍 S3 connectivity testing endpoint
- 📏 File size validation (up to 100MB)
- 🎯 Support for multiple video formats (MP4, AVI, MOV, WMV, FLV, WebM, MKV, M4V)
- ⚡ Built with TypeScript and Express.js
- 🌐 CORS enabled for cross-origin requests

## Prerequisites

- Node.js 22.x (use nvm to manage versions)
- pnpm package manager
- AWS S3 bucket with proper IAM permissions

## Installation

1. Clone the repository and navigate to the project directory

2. Use Node.js version 22:

```bash
nvm use 22
```

3. Install dependencies using pnpm:

```bash
pnpm install
```

4. Copy the environment template and configure your AWS credentials:

```bash
cp env.example .env
```

5. Edit `.env` file with your AWS credentials:

```env
AWS_ACCESS_KEY=your-access-key-here
AWS_SECRET_KEY=your-secret-key-here
AWS_REGION=us-east-1
S3_BUCKET_NAME=your-bucket-name
PORT=3000
```

## Required AWS IAM Permissions

Your IAM user needs the following permissions for the S3 bucket:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:PutObjectAcl",
        "s3:GetBucketLocation",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::your-bucket-name",
        "arn:aws:s3:::your-bucket-name/*"
      ]
    }
  ]
}
```

## Usage

### Development Mode (with auto-restart)

```bash
pnpm run dev
```

### Development Mode (without auto-restart)

```bash
pnpm run dev:ts
```

### Production Build

```bash
pnpm run build
pnpm start
```

### Alternative Development Command

```bash
pnpm run serve
```

## API Endpoints

### Health Check

- **GET** `/health` - Server health status

### S3 Connection Test

- **GET** `/test-connection` - Test S3 bucket connectivity

### Video Upload

- **POST** `/upload-video` - Upload video file to S3
  - Content-Type: `multipart/form-data`
  - Field: `video` (file)
  - Optional field: `s3Key` (custom S3 key)

### Web Interface

- **GET** `/` - Interactive web interface for testing uploads

## Testing the Server

1. Start the development server:

```bash
pnpm run dev
```

2. Open your browser and navigate to `http://localhost:3000`

3. Use the web interface to:
   - Test S3 connectivity
   - Upload video files
   - Monitor upload progress and results

## File Structure

```
├── index.ts          # Main server file
├── package.json      # Package configuration
├── tsconfig.json     # TypeScript configuration
├── nodemon.json      # Nodemon configuration
├── env.example       # Environment variables template
├── upload-test.js    # Legacy upload test script
└── README.md         # This file
```

## Supported Video Formats

- MP4 (video/mp4)
- AVI (video/x-msvideo)
- MOV (video/quicktime)
- WMV (video/x-ms-wmv)
- FLV (video/x-flv)
- WebM (video/webm)
- MKV (video/x-matroska)
- M4V (video/x-m4v)

## Configuration

The server supports the following environment variables:

- `AWS_ACCESS_KEY` (required) - AWS Access Key ID
- `AWS_SECRET_KEY` (required) - AWS Secret Access Key
- `AWS_REGION` (optional) - AWS region, defaults to us-east-1
- `S3_BUCKET_NAME` (optional) - S3 bucket name, defaults to sparkreels-dev
- `PORT` (optional) - Server port, defaults to 3000

## Development Features

### Auto-restart with Nodemon

The development server uses nodemon for automatic restarting when files change:

- Watches TypeScript files (`*.ts`, `*.js`, `*.json`)
- Ignores `node_modules`, `dist`, and test files
- 1-second delay to prevent rapid restarts
- Verbose output for debugging

Configuration is in `nodemon.json` and can be customized as needed.

## Error Handling

The server includes comprehensive error handling for:

- Missing AWS credentials
- S3 connectivity issues
- File upload failures
- Invalid file formats
- File size limits

## Legacy Upload Test Script

The project also includes a legacy command-line upload test script (`upload-test.js`):

```bash
# Run the demo test
pnpm run upload-test

# Upload a single video file
node upload-test.js /path/to/your/video.mp4

# Upload all videos from a directory
node upload-test.js /path/to/videos/directory/
```

## Security Notes

- Never commit your `.env` file to version control
- Use IAM users with minimal required permissions
- Consider implementing authentication for production use
- Validate file types and sizes according to your requirements
