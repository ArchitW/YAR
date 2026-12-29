FROM python:3.12-slim
WORKDIR /app
ENV HF_HOME=/root/.cache/huggingface
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
ARG EMBEDDING_MODEL=BAAI/bge-small-en-v1.5
ARG RERANKER_MODEL=cross-encoder/ettin-reranker-17m-v1
ENV EMBEDDING_MODEL=${EMBEDDING_MODEL} \
    RERANKER_MODEL=${RERANKER_MODEL}
ARG PREFETCH_MODELS=true
RUN if [ "$PREFETCH_MODELS" = "true" ]; then \
      python -c "import os; from sentence_transformers import SentenceTransformer, CrossEncoder; SentenceTransformer(os.environ['EMBEDDING_MODEL'], device='cpu'); CrossEncoder(os.environ['RERANKER_MODEL'], device='cpu')"; \
    fi
COPY . .
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
