package org.traccar.api.resource;

import java.util.Date;
import java.util.List;
import java.util.Map;

import org.traccar.api.ExtendedObjectResource;
import org.traccar.api.security.GeofenceOriginService;
import org.traccar.api.security.GeofenceReadAccessService;
import org.traccar.api.security.GeofenceRules;
import org.traccar.api.security.ServiceAccountUser;
import org.traccar.model.GeofenceFolder;
import org.traccar.model.HiddenGeofenceFolder;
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

@Path("geofenceFolders")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class GeofenceFolderResource extends ExtendedObjectResource<GeofenceFolder> {

    @Inject
    protected GeofenceReadAccessService readAccessService;

    public GeofenceFolderResource() {
        super(GeofenceFolder.class, "name", List.of("name"));
    }

    private User currentUser() throws StorageException {
        return permissionsService.getUser(getUserId());
    }

    private GeofenceRules rules() {
        return new GeofenceRules(storage);
    }

    @Override
    protected void beforeAdd(GeofenceFolder entity) throws Exception {
        User user = currentUser();
        rules().checkTargetFolder(user, entity.getParentid());
        rules().stampNew(user, entity);
    }

    @Override
    protected void beforeUpdate(GeofenceFolder previous, GeofenceFolder entity) throws Exception {
        User user = currentUser();
        rules().checkOwner(user, previous);
        if (entity.getParentid() != previous.getParentid()) {
            rules().checkTargetFolder(user, entity.getParentid());
        }
        rules().keepStamps(previous, entity);
    }

    @Override
    protected void beforeRemove(GeofenceFolder previous) throws Exception {
        rules().checkOwner(currentUser(), previous);
    }

    /** Quitar de mi cuenta la carpeta asignada, con todo lo que contiene. */
    @POST
    @Path("{id}/hide")
    public Response hide(@PathParam("id") long id) throws StorageException {
        User user = currentUser();
        if (user.getAdministrator()) {
            throw new BadRequestException("Administrators see every folder");
        }
        if (readAccessService.hidden(user.getId()).folders().contains(id)) {
            return Response.noContent().build();
        }
        // Solo lo que el usuario ve de verdad (no una carpeta que solo aparece como contexto).
        boolean readable = readAccessService.getReadAccess(user.getId()).folders().stream()
                .anyMatch(folder -> folder.id() == id && !folder.contextOnly());
        if (!readable) {
            throw new NotFoundException();
        }
        GeofenceFolder folder = storage.getObject(GeofenceFolder.class, new Request(
                new Columns.All(), new Condition.Equals("id", id)));
        if (GeofenceRules.owns(user, folder)) {
            throw new BadRequestException("Own folders are deleted, not hidden");
        }
        storage.addPermission(new Permission(User.class, user.getId(), HiddenGeofenceFolder.class, id));
        return Response.noContent().build();
    }

    @DELETE
    @Path("{id}/hide")
    public Response unhide(@PathParam("id") long id) throws StorageException {
        User user = currentUser();
        if (!readAccessService.hidden(user.getId()).folders().contains(id)) {
            throw new NotFoundException();
        }
        storage.removePermission(new Permission(User.class, user.getId(), HiddenGeofenceFolder.class, id));
        return Response.noContent().build();
    }

    /** Solo administradores: autor, quién la tiene, quién la quitó y cuántas geocercas contiene. */
    @GET
    @Path("{id}/origin")
    public Response origin(@PathParam("id") long id) throws StorageException {
        permissionsService.checkAdmin(getUserId());
        GeofenceFolder folder = storage.getObject(GeofenceFolder.class, new Request(
                new Columns.All(), new Condition.Equals("id", id)));
        if (folder == null) {
            throw new NotFoundException();
        }
        return Response.ok(new GeofenceOriginService(storage).folder(folder))
                .header("Cache-Control", "no-store").build();
    }

    @POST
    @Path("{id}/review")
    public Response review(@PathParam("id") long id) throws Exception {
        permissionsService.checkAdmin(getUserId());
        GeofenceFolder folder = storage.getObject(GeofenceFolder.class, new Request(
                new Columns.All(), new Condition.Equals("id", id)));
        if (folder == null) {
            throw new NotFoundException();
        }
        folder.setReviewedBy(getUserId() == ServiceAccountUser.ID ? 0 : getUserId());
        folder.setReviewedAt(new Date());
        storage.updateObject(folder, new Request(
                new Columns.Include("reviewedBy", "reviewedAt"), new Condition.Equals("id", id)));
        return Response.ok(Map.of("reviewedAt", folder.getReviewedAt())).build();
    }

}
