FROM lumate-api:local
USER root
COPY --chown=opentutor:opentutor . /app
WORKDIR /app
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
