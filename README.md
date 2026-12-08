# Portafolio Full-Stack
FULLSTACK 
COMP2053
Ricardo A. Pérez Acevedo

Aplicación web full-stack para guardar, organizar y mostrar mis proyectos universitarios y personales. 

Incluye!!! Un sitio público (frontend), un panel de administración con login, una API REST (backend) y una base de datos PostgreSQL.

## Funcionalidades

Site responsivo.
Inicio, Proyectos, Detalle de proyecto, Sobre mí, Contacto e Inicio de sesión.

Panel ADMIN: 
Crear, editar y eliminar proyectos (CRUD): 
subir fotos, videos y archivos de código; insertar videos de YouTube e Instagram o enlaces; ver y administrar mensajes, editar perfil y foto, cambiar contraseña.

Contact US: 
Validación, proteccion anti-spam.

Autenticacion con JWT.


## Tecnologías

Frontend:
 HTML5, CSS3, JavaScript

Backend:
Node.js 20+ y Express 5

Base de datos:
PostgreSQL

Autenticación:
bcryptjs, JSON Web Tokens


## Despliegue

Ver docs/DEPLOYMENT.md

## Notas

- Los archivos subidos se guardan en la base de datos, por lo que no se pierden cuando el hosting reinicia el servidor. 
Para videos largos es mejor usar un enlace de YouTube o Instagram...

El primer usuario se crea con las variables de `ADMIN_*`; no existe registro público.
