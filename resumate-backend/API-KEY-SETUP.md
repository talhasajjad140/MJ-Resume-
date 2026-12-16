# API key setup

Resume generation uses NVIDIA NIM. Create an API key from the [NVIDIA API Catalog](https://build.nvidia.com/) and keep it in the backend environment file.

## Configure the backend

In `resumate-backend/.env`, set:

```
NVIDIA_API_KEY=your-nvidia-api-key
PORT=3013
RESUME_AI_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
```

The checked-in `.env.example` contains the matching variable names without a key. Keep the actual key in `.env`, which is ignored by Git.

## Start the API

From `resumate-backend`:

```
npm install
npm start
```

The API listens at [http://localhost:3013](http://localhost:3013). Check `http://localhost:3013/health`; `"resumeGenerator": true` means the key was loaded.

## Start the frontend

From `resumate-frontend`:

```
npm install
npm run dev
```

Open [http://localhost:3002](http://localhost:3002). Fill in the candidate profile and job description, then select **Generate resume**. Changing the template redraws the current resume without another AI request.
