FROM golang:1.24-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /collector ./cmd/collector

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /collector /collector
# 8443 = HTTPS fingerprint API (map to 443 in production), 53 = DNS-leak NS, 80 = ACME HTTP-01
EXPOSE 8443 53/udp 53/tcp 80
USER nonroot
ENTRYPOINT ["/collector"]
