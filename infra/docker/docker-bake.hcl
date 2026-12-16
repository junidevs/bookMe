# docker buildx bake -f infra/docker/docker-bake.hcl [--load] [target...]
# Every image comes from the same Dockerfile and shares its `build` stage.

variable "TAG" {
  default = "local"
}

variable "REGISTRY" {
  default = "bookme"
}

group "default" {
  targets = ["api", "web", "panel", "dev-idp", "embed", "ui", "loader", "calendar", "booking-form", "reviews"]
}

# CPUs to build for, e.g. "linux/amd64,linux/arm64" for Graviton. Empty: the builder's own.
variable "PLATFORMS" {
  default = ""
}

target "_common" {
  context    = "."
  dockerfile = "infra/docker/Dockerfile"
  platforms  = PLATFORMS == "" ? [] : split(",", PLATFORMS)
}

target "api" {
  inherits = ["_common"]
  target   = "api"
  tags     = ["${REGISTRY}/api:${TAG}"]
}

target "web" {
  inherits = ["_common"]
  target   = "web"
  tags     = ["${REGISTRY}/web:${TAG}"]
}

target "panel" {
  inherits = ["_common"]
  target   = "panel"
  tags     = ["${REGISTRY}/panel:${TAG}"]
}

target "dev-idp" {
  inherits = ["_common"]
  target   = "dev-idp"
  tags     = ["${REGISTRY}/dev-idp:${TAG}"]
}

target "embed" {
  inherits = ["_common"]
  target   = "embed"
  tags     = ["${REGISTRY}/embed:${TAG}"]
}

target "ui" {
  inherits = ["_common"]
  target   = "module"
  args     = { SOURCE = "packages/ui" }
  tags     = ["${REGISTRY}/ui:${TAG}"]
}

target "loader" {
  inherits = ["_common"]
  target   = "module"
  args     = { SOURCE = "modules/loader" }
  tags     = ["${REGISTRY}/loader:${TAG}"]
}

target "calendar" {
  inherits = ["_common"]
  target   = "module"
  args     = { SOURCE = "modules/calendar" }
  tags     = ["${REGISTRY}/calendar:${TAG}"]
}

target "booking-form" {
  inherits = ["_common"]
  target   = "module"
  args     = { SOURCE = "modules/booking-form" }
  tags     = ["${REGISTRY}/booking-form:${TAG}"]
}

target "reviews" {
  inherits = ["_common"]
  target   = "module"
  args     = { SOURCE = "modules/reviews" }
  tags     = ["${REGISTRY}/reviews:${TAG}"]
}
