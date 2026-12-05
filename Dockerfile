# The site is static and has no build step: Nginx serves site/ as is.
FROM nginx:stable-alpine@sha256:901e593c95dc85f5a729f5765516321366ef4ac401821431d408897e95287d0a
COPY deploy/nginx.conf /etc/nginx/nginx.conf
COPY site/ /usr/share/nginx/html/
ARG SOURCE_COMMIT
RUN printf '%s' "$SOURCE_COMMIT" | grep -Eqx '[a-f0-9]{40}' || { echo 'Build requires a full Git commit SHA in SOURCE_COMMIT' >&2; exit 1; } \
  && printf '{"commit":"%s"}\n' "$SOURCE_COMMIT" > /usr/share/nginx/html/version.json
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/version.json || exit 1
ENTRYPOINT ["nginx", "-g", "daemon off;"]
