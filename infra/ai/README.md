# Serveur d'IA Topnet Solutions (auto-hébergé)

Ollama sert nos modèles ouverts derrière une API compatible OpenAI
(`http://<hôte>:11434/v1`). Aucune donnée ne part vers un service externe :
seuls les fichiers des modèles sont téléchargés, une fois, depuis le registre Ollama.

Le même `docker-compose.yml` tourne partout ; seuls les réglages changent.

| Où | Commande | Réglages (variables d'environnement) |
|---|---|---|
| PC de développement | `docker compose -f infra/ai/docker-compose.yml up -d` | valeurs par défaut |
| Serveur actuel (recherche dans les cours seulement) | `docker compose -f infra/ai/docker-compose.yml -f infra/ai/docker-compose.colocated.yml up -d` | réglages réduits (1 Go, 1 cœur, ~770 Mo mesurés) et branché sur le réseau de la plateforme |
| Serveur GPU Infomaniak | `docker compose -f infra/ai/docker-compose.yml -f infra/ai/docker-compose.gpu.yml up -d` | `AI_MEMORY_LIMIT` selon la RAM de l'instance |

Puis, dans tous les cas : `infra/ai/pull-models.sh` (télécharge les modèles de `models.txt`).

## Vérifier

```bash
curl http://127.0.0.1:11434/v1/embeddings -H "Content-Type: application/json" \
  -d '{"model":"embeddinggemma","input":["test"]}'
docker exec ai-ollama ollama ps     # modèles chargés en mémoire
```

## Serveur GPU Infomaniak : préparation de l'hôte (une fois)

1. Image Ubuntu LTS, puis le pilote NVIDIA (`sudo ubuntu-drivers install`, redémarrage) et `nvidia-smi` pour vérifier.
2. Docker, puis le NVIDIA Container Toolkit (`nvidia-ctk runtime configure --runtime=docker`, redémarrer Docker).
3. Pare-feu : n'ouvrir que SSH et le tunnel (WireGuard) ou le réseau privé ; le port 11434 reste sur `127.0.0.1`
   ou sur l'adresse privée (`AI_BIND=<ip privée>`), jamais sur l'adresse publique : Ollama n'a pas d'authentification.

## Brancher la plateforme

Dans `academy-tutor` : `AI_BASE_URL=http://<hôte>:11434/v1` et `AI_EMBED_MODEL=embeddinggemma`.
Changer de modèle d'embeddings impose de réindexer les cours (`POST /api/tutor/admin/reindex`).

## Mettre à jour Ollama

La version est figée (`OLLAMA_VERSION`, 0.40.21 par défaut). Pour monter de version : essayer d'abord
sur un PC (`OLLAMA_VERSION=x.y.z docker compose ... up -d`), puis changer la valeur par défaut ici.
Les modèles restent dans le volume `ai_models`.
