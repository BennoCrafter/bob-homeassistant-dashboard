FROM python:3.13-alpine
WORKDIR /app
COPY . .
EXPOSE 80
CMD ["python3", "server.py", "--port", "80", "--data", "/app/data"]
