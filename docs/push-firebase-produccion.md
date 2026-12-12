# Paso a producción: push por Firebase con el sonido de EliteTrack

Guía para ejecutar a mano en el VPS. Complementa `push-firebase-sonido-propio.md` (qué hace cada clave
y por qué). Todo se hace en producción (`/opt/traccar`), así que conviene hacerlo en un horario con
poco tráfico: hay dos reinicios de Traccar de unos segundos cada uno.

Requisitos antes de empezar:

- El PR del servidor (canal, sonido y `androidDataOnly`) está fusionado en `main`. `deploy.sh` siempre
  despliega `main`.
- Ya se probó en el ensayo con la app de EliteTrack instalada en un Android.
- Tienes el JSON de la cuenta de servicio del proyecto Firebase `elitetrack-app`
  (Firebase → Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada).
- La versión de la app que van a instalar los usuarios es la que ya probaste.

## 1. Revisar qué va a salir a producción

`deploy.sh` hace `git pull origin main` y despliega todo lo que haya en `main`, no solo este cambio.

```bash
cd /home/elitetrack/traccar
git fetch origin main
git log --oneline HEAD..origin/main          # commits que se van a desplegar
git diff --stat HEAD origin/main -- schema/  # si sale algo, hay cambios de base de datos
```

Si aparecen commits que no esperabas, detente y revísalos antes de seguir.

## 2. Respaldos

```bash
STAMP=$(date +%Y%m%d_%H%M%S)
sudo cp -p /opt/traccar/traccar.xml /opt/traccar/traccar.xml.bak-firebase-$STAMP
sudo cp -p /opt/traccar/tracker-server.jar /opt/traccar/tracker-server.jar.bak-firebase-$STAMP
ls -l /opt/traccar/*.bak-firebase-$STAMP
echo $STAMP    # anótalo: lo necesitas para volver atrás
```

`deploy.sh backend` también guarda su propio respaldo del JAR y de `schema/`. Si el paso 1 mostró
cambios en `schema/`, respalda además la base de datos como en los despliegues anteriores.

## 3. Desplegar el servidor nuevo (sin tocar todavía `traccar.xml`)

```bash
cd /home/elitetrack/traccar
bash deploy.sh backend
```

Debe terminar con "Traccar reiniciado correctamente". Con el JAR nuevo y sin claves nuevas el
servidor se comporta igual que antes: los push siguen saliendo por `traccar`. Comprueba:

```bash
sudo systemctl is-active traccar
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8082/   # 200 (usa el web.port de traccar.xml si no es 8082)
```

Entra a la web y verifica que todo funciona normal antes de seguir.

## 4. Agregar las claves de Firebase en `traccar.xml`

```bash
sudo nano /opt/traccar/traccar.xml
```

1. En `notificator.types` agrega `firebase` **al final de lo que ya hay**, sin quitar `traccar`
   (por ejemplo, si hoy dice `web,mail,command,traccar`, queda `web,mail,command,traccar,firebase`).
2. Antes de `</properties>` agrega:

   ```xml
   <entry key='notificator.firebase.serviceAccount'><![CDATA[PEGA AQUÍ EL JSON COMPLETO]]></entry>
   <entry key='notificator.firebase.androidChannel'>alertas_elitetrack</entry>
   <entry key='notificator.firebase.androidDataOnly'>true</entry>
   ```

   Usa los mismos valores que funcionaron en el ensayo. `androidDataOnly` solo si la app instalada
   es la 1.2.0 o posterior (logo a color); si no, omite esa línea.

Verifica el archivo antes de reiniciar. Este comando no muestra la clave privada, solo confirma que
el XML y el JSON son válidos:

```bash
sudo python3 - <<'EOF'
import json, xml.etree.ElementTree as ET
props = {e.get('key'): e.text for e in ET.parse('/opt/traccar/traccar.xml').getroot().iter('entry')}
print('notificator.types =', props.get('notificator.types'))
sa = json.loads(props['notificator.firebase.serviceAccount'])
print('project_id =', sa['project_id'], '| client_email =', sa['client_email'])
print('androidChannel =', props.get('notificator.firebase.androidChannel'))
print('androidDataOnly =', props.get('notificator.firebase.androidDataOnly'))
EOF
```

Debe mostrar `project_id = elitetrack-app` y `firebase` dentro de `notificator.types`. Si da error,
corrige el archivo: no reinicies con un XML roto.

## 5. Reiniciar Traccar

```bash
sudo systemctl restart traccar && sleep 10 && sudo systemctl is-active traccar
sudo journalctl -u traccar -n 50 --no-pager
```

Agregar `firebase` a `notificator.types` no envía nada todavía: ninguna notificación lo tiene marcado.

## 6. Primer usuario de prueba

Empieza con tu propio usuario o uno de confianza:

1. Instala el APK de EliteTrack en su celular e inicia sesión.
2. Desinstala Traccar Manager de ese celular.
3. En la web: Ajustes → Usuarios → el usuario → Atributos → `notificationTokens`. Debe quedar solo el
   token de la app de EliteTrack. Si hay varios y no sabes cuál es, bórralo y vuelve a abrir la app.
4. Ajustes → Notificaciones: duplica la notificación que recibe ese usuario (por ejemplo, Jammer y
   batería) y en la copia marca `firebase` en lugar de `traccar` (deja `web`). Vincula al usuario
   con la copia y desvincúlalo de la original.
5. En Atributos del usuario agrega `pushApp` con valor `elitetrack`. Sin él, el interruptor **Push**
   del módulo Alertas le envía por `traccar` y traccar.org le borra el token de la app de EliteTrack.
6. Provoca un evento real o espera uno y confirma que el push llega con el sonido de la empresa y
   que al tocarlo abre el evento. Si no llega, mira el log:

   ```bash
   sudo journalctl -u traccar --since "10 min ago" --no-pager | grep -i firebase
   ```

## 7. Migrar al resto, usuario por usuario

Repite el paso 6 (puntos 1 a 5) con cada usuario. Regla fija:

**Nunca marques `traccar` y `firebase` en la misma notificación.** Los dos usan `notificationTokens`
y cada uno borra los tokens que no reconoce, así que el usuario dejaría de recibir push.

Mientras dure la migración habrá dos notificaciones por tipo:

| Notificación | Canales | Usuarios |
| --- | --- | --- |
| Jammer y batería (Traccar Manager) | `traccar,web` | Aún sin migrar |
| Jammer y batería (EliteTrack) | `firebase,web` | Ya migrados |

Cuando ya no quede nadie en las notificaciones con `traccar`, bórralas y, en otro momento con
respaldo, quita `traccar` de `notificator.types` y reinicia.

## Volver atrás

Si abriste otra terminal, define antes `STAMP=` con el valor que anotaste en el paso 2.

**Solo Firebase falla (el servidor anda bien):** vuelve a vincular a los usuarios migrados con las
notificaciones `traccar,web`, desvincúlalos de las de `firebase`, y pídeles abrir Traccar Manager
para que registre su token otra vez. No hace falta reiniciar.

**Quitar la configuración de Firebase:**

```bash
sudo cp -p /opt/traccar/traccar.xml.bak-firebase-$STAMP /opt/traccar/traccar.xml
sudo systemctl restart traccar
```

**Volver al JAR anterior** (si el servidor nuevo falla):

```bash
sudo cp -p /opt/traccar/tracker-server.jar.bak-firebase-$STAMP /opt/traccar/tracker-server.jar
sudo cp -p /opt/traccar/traccar.xml.bak-firebase-$STAMP /opt/traccar/traccar.xml
sudo systemctl restart traccar
```

Si el despliegue trajo cambios en `schema/`, volver al JAR anterior puede no bastar: usa el
respaldo de base de datos.
