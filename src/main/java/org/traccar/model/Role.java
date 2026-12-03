package org.traccar.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.traccar.storage.QueryIgnore;
import org.traccar.storage.StorageName;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

@StorageName("tc_roles")
public class Role extends BaseModel {

    public static final String SUPER_ADMIN_NAME = "Super administrador";
    public static final String DEFAULT_NAME = "Sin asignar";

    private String name;

    private Set<String> menuKeys = new LinkedHashSet<>();

    private int userCount;

    private Map<String, String> access = new LinkedHashMap<>();

    @QueryIgnore
    public Map<String, String> getAccess() {
        return access;
    }

    @QueryIgnore
    public void setAccess(Map<String, String> access) {
        this.access = access != null ? new LinkedHashMap<>(access) : new LinkedHashMap<>();
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    @QueryIgnore
    public Set<String> getMenuKeys() {
        return menuKeys;
    }

    @QueryIgnore
    public void setMenuKeys(Set<String> menuKeys) {
        this.menuKeys = menuKeys != null ? new LinkedHashSet<>(menuKeys) : new LinkedHashSet<>();
    }

    @QueryIgnore
    public int getUserCount() {
        return userCount;
    }

    @QueryIgnore
    public void setUserCount(int userCount) {
        this.userCount = userCount;
    }

    @QueryIgnore
    @JsonProperty(value = "system", access = JsonProperty.Access.READ_ONLY)
    public boolean isSystem() {
        return isSystemName(name);
    }

    public static boolean isSystemName(String name) {
        return SUPER_ADMIN_NAME.equals(name) || DEFAULT_NAME.equals(name);
    }

}
