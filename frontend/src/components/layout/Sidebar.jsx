import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutDashboard,
  Users,
  Camera,
  Video,
  BookOpen,
  HardDrive,
  Bell,
  BarChart3,
  Settings,
  LogOut,
  UserCircle,
} from 'lucide-react';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';

const Sidebar = () => {
  const { user, logout, isAdmin, isManager, isPhotoEditor, isVideoEditor, isAlbumDesigner } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Navigation items based on role
  const getNavItems = () => {
    const items = [];

    // Dashboard - everyone except album designers (they go directly to Albums)
    if (!isAlbumDesigner()) {
      items.push({
        icon: LayoutDashboard,
        label: 'Dashboard',
        path: '/dashboard',
      });
    }

    // Clients - admin and manager
    if (isAdmin() || isManager()) {
      items.push({
        icon: Users,
        label: 'Clients',
        path: '/clients',
      });
    }

    // Photo Editing - admin, manager, photo editors
    if (isAdmin() || isManager() || isPhotoEditor()) {
      items.push({
        icon: Camera,
        label: 'Photo Editing',
        path: '/photo-editing',
      });
    }

    // Video Editing - admin, manager, video editors
    if (isAdmin() || isManager() || isVideoEditor()) {
      items.push({
        icon: Video,
        label: 'Video Editing',
        path: '/video-editing',
      });
    }

    // Albums - admin, manager, album designers
    if (isAdmin() || isManager() || isAlbumDesigner()) {
      items.push({
        icon: BookOpen,
        label: 'Albums',
        path: '/albums',
      });
    }

    // HDD Management - admin, manager, accounts
    if (isAdmin() || isManager() || user?.role === 'accounts') {
      items.push({
        icon: HardDrive,
        label: 'HDD / Data',
        path: '/hdd-management',
      });
    }

    // Notifications - everyone except album designers
    if (!isAlbumDesigner()) {
      items.push({
        icon: Bell,
        label: 'Notifications',
        path: '/notifications',
      });
    }

    // Reports - admin and manager
    if (isAdmin() || isManager()) {
      items.push({
        icon: BarChart3,
        label: 'Reports',
        path: '/reports',
      });
    }

    // User Management - admin only
    if (isAdmin()) {
      items.push({
        icon: Settings,
        label: 'User Management',
        path: '/users',
      });
    }

    return items;
  };

  const navItems = getNavItems();

  return (
    <aside className="sidebar flex flex-col">
      {/* Logo */}
      <div className="p-6 border-b border-border/50">
        <h1 className="text-xl font-bold tracking-tight">
          <span className="text-primary">LIGHT</span>BUCKET
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">Post-Production CRM</p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              cn('sidebar-nav-item', isActive && 'active')
            }
          >
            <item.icon className="w-5 h-5" />
            <span className="text-sm font-medium">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* User Section */}
      <div className="p-4 border-t border-border/50">
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center">
            <UserCircle className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{user?.name}</p>
            <p className="text-xs text-muted-foreground capitalize">{user?.role?.replace('_', ' ')}</p>
          </div>
        </div>
        <Button
          variant="ghost"
          className="w-full mt-2 justify-start gap-3 text-muted-foreground hover:text-foreground"
          onClick={handleLogout}
          data-testid="logout-btn"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </Button>
      </div>
    </aside>
  );
};

export default Sidebar;
