FROM node:22-alpine AS research-build
WORKDIR /build
COPY research_frontend/package.json ./
RUN npm install --no-audit --no-fund
COPY research_frontend/ .
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
COPY database database
COPY references references
COPY static static
COPY tools tools
COPY server.py .
RUN python tools/ingest_research.py
COPY --from=research-build /build/dist research_frontend/dist
RUN useradd --create-home --uid 10001 appuser
USER appuser
EXPOSE 8765
CMD ["uvicorn","backend.main:create_app","--factory","--host","0.0.0.0","--port","8765"]
