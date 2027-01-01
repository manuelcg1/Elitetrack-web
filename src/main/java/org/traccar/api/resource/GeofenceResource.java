/*
 * Copyright 2016 - 2026 Anton Tananaev (anton@traccar.org)
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.traccar.api.resource;

import java.util.List;
import java.util.Map;

import org.traccar.api.ExtendedObjectResource;
import org.traccar.api.security.GeofenceOriginService;
import org.traccar.api.security.GeofenceReadAccessService;
import org.traccar.api.security.GeofenceRules;
import org.traccar.api.security.ServiceAccountUser;
import org.traccar.helper.model.GeofenceFolderHierarchy;
import org.traccar.model.Geofence;
import org.traccar.model.HiddenGeofence;
import org.traccar.model.Permission;
import org.traccar.model.User;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.Date;

@Path("geofences")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class GeofenceResource extends ExtendedObjectResource<Geofence> {

    @Inject
    protected GeofenceReadAccessService readAccessService;

    public GeofenceResource() {
        super(Geofence.class, "name", List.of("name"));
    }

    private User currentUser() throws StorageException {
        return permissionsService.getUser(getUserId());
    }

    private GeofenceRules rules() {
        return new GeofenceRules(storage);
    }

    @Override
    protected void beforeAdd(Geofence entity) throws Exception {
        User user = currentUser();
        rules().checkTargetFolder(user, GeofenceFolderHierarchy.folderId(entity));
        rules().stampNew(user, entity);
    }

    @Override
    protected void beforeUpdate(Geofence previous, Geofence entity) throws Exception {
        User user = currentUser();
        rules().checkOwner(user, previous);
        long folder = GeofenceFolderHierarchy.folderId(entity);
        if (folder != GeofenceFolderHierarchy.folderId(previous)) {
            rules().checkTargetFolder(user, folder);
        }
        rules().keepStamps(previous, entity);
    }

    @Override
    protected void beforeRemove(Geofence previous) throws Exception {
        rules().checkOwner(currentUser(), previous);
    }

    // Separate from the direct-assignment list used by the Connections editor.
    @GET
    @Path("read-access")
    public Response getReadAccess() throws StorageException {
        return Response.ok(readAccessService.getReadAccess(getUserId()))
                .header("Cache-Control", "no-store").build();
    }

    @GET
    @Path("read-access/{id}")
    public Response getReadableGeofence(@PathParam("id") long id) throws StorageException {
        Geofence result = readAccessService.getReadAccess(getUserId()).geofences().stream()
                .map(GeofenceReadAccessService.GeofenceEntry::geofence)
                .filter(geofence -> geofence.getId() == id)
                .findFirst().orElseThrow(NotFoundException::new);
        return Response.ok(result).header("Cache-Control", "no-store").build();
    }

    /** Lo que el usuario quitó de su cuenta y puede recuperar (geocercas y carpetas). */
    @GET
    @Path("hidden")
    public Response getHidden() throws StorageException {
        return Response.ok(readAccessService.getHiddenItems(getUserId()))
                .header("Cache-Control", "no-store").build();
    }

    /**
     * Quitar de mi cuenta: la geocerca sigue existiendo y asignada; el usuario deja de verla en el mapa,
     * reportes y alertas. Lo propio se elimina, no se oculta.
     */
    @POST
    @Path("{id}/hide")
    public Response hide(@PathParam("id") long id) throws StorageException {
        User user = currentUser();
        if (user.getAdministrator()) {
            throw new BadRequestException("Administrators see every geofence");
        }
        if (readAccessService.hidden(user.getId()).geofences().contains(id)) {
            return Response.noContent().build();
        }
        if (!readAccessService.canReadGeofence(user.getId(), id)) {
            throw new NotFoundException();
        }
        Geofence geofence = storage.getObject(Geofence.class, new Request(
                new Columns.All(), new Condition.Equals("id", id)));
        if (GeofenceRules.owns(user, geofence)) {
            throw new BadRequestException("Own geofences are deleted, not hidden");
        }
        storage.addPermission(new Permission(User.class, user.getId(), HiddenGeofence.class, id));
        return Response.noContent().build();
    }

    /** Recuperar: vuelve a verla si todavía le está asignada. */
    @DELETE
    @Path("{id}/hide")
    public Response unhide(@PathParam("id") long id) throws StorageException {
        User user = currentUser();
        if (!readAccessService.hidden(user.getId()).geofences().contains(id)) {
            throw new NotFoundException();
        }
        storage.removePermission(new Permission(User.class, user.getId(), HiddenGeofence.class, id));
        return Response.noContent().build();
    }

    /** Solo administradores: autor, quién la tiene y quién la quitó de su cuenta. */
    @GET
    @Path("{id}/origin")
    public Response origin(@PathParam("id") long id) throws StorageException {
        permissionsService.checkAdmin(getUserId());
        Geofence geofence = storage.getObject(Geofence.class, new Request(
                new Columns.All(), new Condition.Equals("id", id)));
        if (geofence == null) {
            throw new NotFoundException();
        }
        return Response.ok(new GeofenceOriginService(storage).geofence(geofence))
                .header("Cache-Control", "no-store").build();
    }

    /** Solo administradores: una sola marca de revisión para todos. */
    @POST
    @Path("{id}/review")
    public Response review(@PathParam("id") long id) throws Exception {
        permissionsService.checkAdmin(getUserId());
        Geofence geofence = storage.getObject(Geofence.class, new Request(
                new Columns.All(), new Condition.Equals("id", id)));
        if (geofence == null) {
            throw new NotFoundException();
        }
        geofence.setReviewedBy(getUserId() == ServiceAccountUser.ID ? 0 : getUserId());
        geofence.setReviewedAt(new Date());
        storage.updateObject(geofence, new Request(
                new Columns.Include("reviewedBy", "reviewedAt"), new Condition.Equals("id", id)));
        return Response.ok(Map.of("reviewedAt", geofence.getReviewedAt())).build();
    }

    /** Solo administradores: cuántas geocercas y carpetas de usuarios esperan revisión. */
    @GET
    @Path("review-pending")
    public Response reviewPending() throws StorageException {
        permissionsService.checkAdmin(getUserId());
        return Response.ok(new GeofenceOriginService(storage).pending())
                .header("Cache-Control", "no-store").build();
    }

}
