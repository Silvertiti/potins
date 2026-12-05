# Stage 1: Build Rust binary
FROM rust:1-slim-bookworm AS builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends pkg-config ca-certificates && rm -rf /var/lib/apt/lists/*

COPY Cargo.toml ./
COPY migrations ./migrations
COPY src ./src

RUN cargo build --release

# Stage 2: Minimal sovereign runtime
FROM debian:bookworm-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /data/media

COPY --from=builder /app/target/release/potins-backend /usr/local/bin/potins-backend

EXPOSE 3000
CMD ["/usr/local/bin/potins-backend"]
