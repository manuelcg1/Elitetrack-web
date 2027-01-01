package org.traccar.model;

import java.util.Date;

/** Autoría y revisión de geocercas y carpetas de geocercas. */
public interface GeofenceOwnership {

    long getCreatedBy();

    void setCreatedBy(long createdBy);

    Date getCreatedAt();

    void setCreatedAt(Date createdAt);

    long getReviewedBy();

    void setReviewedBy(long reviewedBy);

    Date getReviewedAt();

    void setReviewedAt(Date reviewedAt);

}
