# Diseño de la base de datos

Motor: PostgreSQL. Script de creación: [`backend/db/migrations/001_init.sql`](../backend/db/migrations/001_init.sql) (se aplica con `npm run migrate`, o automáticamente con `npm start`).

## Modelo entidad-relación

```mermaid
erDiagram
    USERS ||--o{ PROJECTS : "crea (author_id)"
    CATEGORIES ||--o{ PROJECTS : "clasifica (category_id)"
    PROJECTS ||--o{ MEDIA : "contiene (project_id)"
    MEDIA ||--o| MEDIA_DATA : "bytes del archivo (media_id)"
    MEDIA ||--o| PROFILE : "foto de perfil (avatar_id)"

    USERS { int id PK
            text email UK
            text password_hash
            text name
            timestamptz created_at }
    CATEGORIES { int id PK
                 text name UK
                 text slug UK }
    PROJECTS { int id PK
               text slug UK
               text title
               text summary
               text description
               text_array tech_stack
               text github_url
               text live_url
               bool featured
               bool published
               int author_id FK
               int category_id FK
               timestamptz created_at
               timestamptz updated_at }
    MEDIA { int id PK
            int project_id FK
            text kind
            text caption
            int position
            text filename
            text mime_type
            int size
            text provider
            text external_id
            text embed_url
            text original_url
            timestamptz created_at }
    MEDIA_DATA { int media_id PK,FK
                 bytea bytes }
    PROFILE { int id PK
              text name
              text headline
              text bio
              text location
              text email
              text github
              text linkedin
              text instagram
              text youtube
              text_array skills
              int avatar_id FK
              timestamptz updated_at }
    MESSAGES { int id PK
               text name
               text email
               text subject
               text body
               bool read
               timestamptz created_at }
```

`MESSAGES` no se relaciona con otras tablas: son mensajes de visitantes anónimos.

## Esquema relacional

- `users(id PK, email UNIQUE, password_hash, name, created_at)`
- `categories(id PK, name UNIQUE, slug UNIQUE)`
- `projects(id PK, slug UNIQUE, title, summary, description, tech_stack[], github_url, live_url, featured, published, author_id FK→users, category_id FK→categories ON DELETE SET NULL, created_at, updated_at)`
- `media(id PK, project_id FK→projects ON DELETE CASCADE, kind CHECK IN (IMAGE, VIDEO, FILE, EMBED), caption, position, filename, mime_type, size, provider, external_id, embed_url, original_url, created_at)`
- `media_data(media_id PK/FK→media ON DELETE CASCADE, bytes)`
- `profile(id PK CHECK id=1, …, avatar_id FK→media ON DELETE SET NULL)`
- `messages(id PK, name, email, subject, body, read, created_at)`

## Normalización

- **1FN:** todos los atributos son atómicos, salvo `tech_stack` y `skills`, que son listas de etiquetas simples (arreglos nativos de PostgreSQL) que solo se muestran, sin consultas relacionales sobre ellas.
- **2FN / 3FN:** las categorías están en su propia tabla (no se repite el nombre en cada proyecto), y el contenido binario está separado de los metadatos del archivo (`media_data`) para que las consultas de listado no carguen los bytes.
- `profile` es una tabla de una sola fila (`id = 1`) porque el sitio tiene un único dueño.

## Diccionario de datos

| Tabla | Columna | Tipo | Restricciones | Descripción |
|---|---|---|---|---|
| users | id | serial | PK | Identificador |
| users | email | text | UNIQUE, NOT NULL | Correo de inicio de sesión (en minúsculas) |
| users | password_hash | text | NOT NULL | Hash bcrypt de la contraseña |
| users | name | text | NOT NULL | Nombre visible |
| categories | slug | text | UNIQUE, NOT NULL | Versión para URL del nombre |
| projects | slug | text | UNIQUE, NOT NULL | Identificador legible en la URL (`/projects/mi-proyecto`) |
| projects | title / summary | text | NOT NULL | Título y resumen mostrados en la tarjeta |
| projects | description | text | NOT NULL, defecto '' | Descripción larga |
| projects | tech_stack | text[] | NOT NULL, defecto '{}' | Tecnologías usadas |
| projects | github_url / live_url | text | NULL | Enlaces al repositorio y a la demo |
| projects | featured | boolean | defecto false | Aparece en la página de inicio |
| projects | published | boolean | defecto true | Los borradores solo los ve el administrador |
| projects | author_id | integer | FK users, NOT NULL | Autor del proyecto |
| projects | category_id | integer | FK categories, NULL | Categoría (si se borra, queda en NULL) |
| media | kind | text | CHECK | IMAGE, VIDEO, FILE (código, zip, pdf) o EMBED (YouTube, Instagram, enlace) |
| media | position | integer | defecto 0 | Orden; la primera imagen es la portada |
| media | provider / external_id | text | NULL | youtube, instagram o link, y su identificador |
| media | embed_url / original_url | text | NULL | URL del iframe y URL original |
| media | project_id | integer | FK projects, NULL | NULL cuando es la foto de perfil |
| media_data | bytes | bytea | NOT NULL | Contenido del archivo |
| profile | avatar_id | integer | FK media, NULL | Foto de perfil |
| messages | read | boolean | defecto false | Marcado como leído en el panel |
