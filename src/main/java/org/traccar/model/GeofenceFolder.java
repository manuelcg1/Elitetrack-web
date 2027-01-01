package org.traccar.model;

import org.traccar.storage.StorageName;

import java.util.Date;

@StorageName("tc_geofence_folders")
public class GeofenceFolder extends ExtendedModel implements GeofenceOwnership {

    private String name;

    private String description;

    private long parentid;

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public long getParentid() {
        return parentid;
    }

    public void setParentid(long parentid) {
        this.parentid = parentid;
    }

    // Quién la creó y si un administrador ya la revisó (0 / null en las anteriores a este cambio = EliteTrack).
    private long createdBy;

    public long getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(long createdBy) {
        this.createdBy = createdBy;
    }

    private Date createdAt;

    public Date getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Date createdAt) {
        this.createdAt = createdAt;
    }

    private long reviewedBy;

    public long getReviewedBy() {
        return reviewedBy;
    }

    public void setReviewedBy(long reviewedBy) {
        this.reviewedBy = reviewedBy;
    }

    private Date reviewedAt;

    public Date getReviewedAt() {
        return reviewedAt;
    }

    public void setReviewedAt(Date reviewedAt) {
        this.reviewedAt = reviewedAt;
    }

}
