package org.traccar.model;

import org.traccar.storage.StorageName;

@StorageName("tc_role_menus")
public class RoleMenu extends BaseModel {

    private long roleId;

    private String menuKey;

    public long getRoleId() {
        return roleId;
    }

    public void setRoleId(long roleId) {
        this.roleId = roleId;
    }

    public String getMenuKey() {
        return menuKey;
    }

    public void setMenuKey(String menuKey) {
        this.menuKey = menuKey;
    }

    private String accessLevel;

    /** «view» o «edit» en los módulos con niveles; vacío en pantallas y módulos sin niveles. */
    public String getAccessLevel() {
        return accessLevel;
    }

    public void setAccessLevel(String accessLevel) {
        this.accessLevel = accessLevel;
    }

}
