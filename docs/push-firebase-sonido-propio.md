# Push por Firebase con el sonido de EliteTrack

Hoy los push salen por el canal `traccar`: el servidor los entrega a traccar.org y llegan a la
app oficial Traccar Manager, que solo reproduce el sonido del sistema. Para usar el sonido de la
empresa, los push deben salir por el canal `firebase` hacia la app propia de EliteTrack, con un
proyecto Firebase propio.

Este documento cubre solo el servidor. Los pasos para producción están en `push-firebase-produccion.md`. La app (canal Android con el sonido en `res/raw`) es otra etapa.

## Claves de `traccar.xml`

| Clave | Por defecto | Uso |
| --- | --- | --- |
| `notificator.types` | `web,mail,command` | Lista de canales activos. Hay que agregar `firebase` a la lista que ya tenga el servidor. |
| `notificator.firebase.serviceAccount` | (ninguno) | Contenido completo del JSON de la cuenta de servicio de Firebase. |
| `notificator.firebase.androidChannel` | (ninguno) | Id del canal de notificación Android que crea la app, por ejemplo `alertas_elitetrack`. Sin valor no se envía canal y la app usa el suyo por defecto. |
| `notificator.firebase.sound` | `default` | Nombre del sonido incluido en la app (en Android, el archivo de `res/raw` sin extensión). `default` es el sonido del sistema. |

Sin las dos claves nuevas el canal `firebase` se comporta igual que antes: sin canal y con sonido `default`.

**En Android 8 o superior el sonido lo decide el canal**, no `notificator.firebase.sound`. Por eso
lo importante es `notificator.firebase.androidChannel`: debe ser exactamente el id del canal que
crea la app con el sonido de la empresa. `notificator.firebase.sound` solo cuenta en Android 7 o
anterior (y en iPhone, que hoy no se usa). Un Android que ya creó el canal conserva su sonido aunque
la app cambie: para cambiar el sonido, la app debe crear un canal con otro id y el servidor usar ese id.

## Activación

1. **Cuenta de servicio.** En la consola de Firebase del proyecto de EliteTrack:
   Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada. Descarga un JSON.
   Guárdalo fuera del repositorio; es una credencial.
2. **`traccar.xml`.** El JSON va como texto dentro de la clave. Usa `CDATA` para no tener que
   escapar comillas:

   ```xml
   <entry key='notificator.types'>…canales actuales…,firebase</entry>
   <entry key='notificator.firebase.serviceAccount'><![CDATA[{"type":"service_account","project_id":"…", … }]]></entry>
   <entry key='notificator.firebase.androidChannel'>alertas_elitetrack</entry>
   <entry key='notificator.firebase.sound'>alerta_elitetrack</entry>
   ```

   Mantén `traccar` en la lista mientras queden usuarios en Traccar Manager. Agregar un canal a
   `notificator.types` no lo activa en ninguna notificación: solo permite elegirlo.
3. **Reiniciar Traccar.** `traccar.xml` se lee al arrancar. El canal `firebase` se crea recién con
   el primer push, así que un JSON mal copiado no impide arrancar: aparece como error en el log
   al primer envío y ese push no sale. Prueba primero en el ensayo (`debug-ensayo.xml`) antes de
   tocar `/opt/traccar/traccar.xml`.
4. **Probar en el ensayo** con un celular que tenga la app de EliteTrack y una notificación de prueba
   con canal `firebase` (ver "Prueba sin el equipo" en `notificaciones-push.md`).

## Advertencia: `traccar` y `firebase` comparten los tokens

Los dos canales leen el mismo atributo de usuario, `notificationTokens`, donde la app guarda el
token de su celular. Cada canal **borra los tokens que su servicio rechaza**:

- `traccar` envía los tokens a traccar.org, que no reconoce los de la app de EliteTrack y los borra.
- `firebase` envía los tokens al proyecto Firebase de EliteTrack, que no reconoce los de Traccar
  Manager y los borra.

Si una notificación tiene activos `traccar` y `firebase` a la vez, cada canal elimina los tokens
del otro y el usuario deja de recibir push en uno o en ambos celulares.

**Nunca actives `traccar` y `firebase` en la misma notificación.** Migra usuario por usuario.

## Migración por usuario

Una notificación se envía a todos los usuarios vinculados con los canales que tenga marcados. Para
migrar sin cortar los push a nadie, cada notificación debe tener solo usuarios del mismo tipo:

1. Instala la app de EliteTrack en el celular del usuario e inicia sesión. La app guarda su token
   en `notificationTokens`.
2. Desinstala Traccar Manager de ese celular (o cierra su sesión) para que no vuelva a escribir su token.
3. Revisa el atributo `notificationTokens` del usuario (Ajustes → Usuarios → usuario → Atributos).
   Debe quedar solo el token de la app de EliteTrack. Si hay más de uno y no sabes cuál es cuál,
   bórralo y vuelve a abrir la app de EliteTrack para que lo registre de nuevo.
4. Duplica las notificaciones que el usuario recibe por `traccar` y marca en la copia el canal
   `firebase` en lugar de `traccar` (deja `web` si lo tenía). Vincula al usuario con la copia y
   desvincúlalo de la original.
5. En los atributos del usuario agrega `pushApp` con valor `elitetrack`. Así el interruptor **Push**
   del módulo Alertas le envía por `firebase`; sin ese atributo le envía por `traccar` (Traccar Manager).
6. Prueba con un evento del ensayo o del equipo que el push llegue con el sonido de la empresa.
7. Cuando ya no queden usuarios en las notificaciones con `traccar`, bórralas y quita `traccar`
   de `notificator.types`.

Ejemplo de estado intermedio correcto:

| Notificación | Canales | Usuarios |
| --- | --- | --- |
| Jammer y batería (Traccar Manager) | `traccar,web` | Usuarios aún sin migrar |
| Jammer y batería (EliteTrack) | `firebase,web` | Usuarios ya migrados |

### Push del módulo Alertas

El interruptor **Push** de Alertas no tiene canales para marcar: elige por usuario. Con el atributo
de usuario `pushApp` = `elitetrack` envía por `firebase`; sin él, por `traccar`. Si solo uno de los
dos está en `notificator.types`, usa ese para todos. Olvidar el atributo en un usuario migrado hace
que traccar.org le borre el token de la app de EliteTrack.

## Logo a color: avisos como "datos" (opcional)

Android dibuja con un solo color el ícono pequeño de cualquier aviso. Para que el aviso muestre
además el logo de EliteTrack a color (a la derecha), la app tiene que dibujarlo ella misma. Eso
solo es posible con la app cerrada si el servidor envía el aviso como "datos":

```xml
<entry key='notificator.firebase.androidDataOnly'>true</entry>
```

Con la clave en `true`, a Android le llega solo `title`, `body`, `eventId` y `channel` con
prioridad alta, y la app EliteTrack (versión 1.2.0 o posterior) muestra el aviso con el canal
`alertas_elitetrack`, su sonido, el ícono en verde de marca y el logo a color. En iOS no cambia
nada: sigue llegando la alerta normal.

Importante:

- Solo sirve para la app EliteTrack. Una app que no maneje mensajes de datos no mostraría nada,
  pero el canal `firebase` solo llega a tokens del proyecto `elitetrack-app`, así que Traccar
  Manager (canal `traccar`) no se ve afectado.
- Probar primero en el ensayo. Sin la clave, o con `false`, el envío es igual que antes.
- Para volver atrás basta con borrar la clave y reiniciar Traccar.

## Volver atrás

Quita `firebase` de `notificator.types` y las dos claves nuevas, reinicia Traccar, y vuelve a
vincular a los usuarios con las notificaciones de `traccar`. Cada usuario debe abrir Traccar
Manager para que registre su token otra vez.
