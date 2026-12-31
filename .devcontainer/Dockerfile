FROM mcr.microsoft.com/devcontainers/base:ubuntu26.04

COPY --from=ghcr.io/jdx/mise:2026.12.22 /usr/local/bin/mise /usr/local/bin/mise
COPY --chmod=755 post-start.sh /usr/local/bin/devcontainer-post-start
COPY --chmod=644 gh-auth.sh /usr/local/share/gh-auth.sh

# Shims make tools available everywhere; activation also loads [env] in interactive shells
ENV PATH="/home/vscode/.local/share/mise/shims:${PATH}"
RUN echo 'eval "$(mise activate bash)"' >> /etc/bash.bashrc \
    && echo 'eval "$(mise activate zsh)"' >> /etc/zsh/zshrc \
    && echo '. /usr/local/share/gh-auth.sh' | tee -a /etc/bash.bashrc >> /etc/zsh/zshrc
