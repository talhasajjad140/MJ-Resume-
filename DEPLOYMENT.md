# MJ Ai deployment

The app is set up for a Vercel frontend and a Render API. The repository is a monorepo: Vercel uses `resumate-frontend`, and Render uses the root `render.yaml` blueprint for `resumate-backend`.

## Deploy the API on Render

1. Push this folder to a GitHub repository and connect that repository to Render.
2. Create a new Blueprint and select the repository. Render reads `render.yaml` from the repository root and creates the `mj-ai-api` web service.
3. Add the `NVIDIA_API_KEY` secret to the Render service. Do not put its value in `render.yaml` or commit a `.env` file.
4. After the frontend has a Vercel URL, set `FRONTEND_ORIGINS` to that exact origin, for example `https://mj-ai.vercel.app`. For a later custom domain, include each frontend origin as a comma-separated value.
5. Wait for the service health check at `/health` to pass. Render assigns the API an `onrender.com` URL.

## Deploy the frontend on Vercel

1. Import the same GitHub repository as a Vercel project.
2. Set the project Root Directory to `resumate-frontend` and leave the Next.js framework preset enabled.
3. Add `NEXT_PUBLIC_API_URL` with the Render API URL, such as `https://mj-ai-api.onrender.com`. Set it for Production and Preview if you want both environments to call the API.
4. Deploy, then copy the production Vercel origin into Render's `FRONTEND_ORIGINS` setting and redeploy the API.

## Add a domain later

When you register a domain, add the main domain and optional `www` host to the Vercel project. Add an API subdomain such as `api.example.com` to the Render service. Follow the DNS records shown by those dashboards, then change `NEXT_PUBLIC_API_URL` to `https://api.example.com` and `FRONTEND_ORIGINS` to the Vercel domain origins. Redeploy both services after changing environment variables.

The Render service is configured on the free plan for this initial deployment. Free web services can sleep while idle, so the first request after inactivity may take longer.

Platform setup references: [Vercel monorepos](https://vercel.com/docs/monorepos), [Render monorepos](https://render.com/docs/monorepo-support), and [Render environment variables](https://render.com/docs/configure-environment-variables).
