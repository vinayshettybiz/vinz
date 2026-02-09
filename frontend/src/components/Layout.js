import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  LayoutDashboard,
  BarChart3,
  Users,
  LogOut,
  Menu,
  ChevronDown,
  Camera,
  Eye,
  UserCircle,
  Building,
} from "lucide-react";

const Layout = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isAdmin = user?.role === "admin";

  // Navigation based on role
  const navigation = isAdmin
    ? [
        { name: "Dashboard", href: "/", icon: Eye, description: "View-only" },
        { name: "Reports", href: "/reports", icon: BarChart3, description: "Analytics" },
        { name: "CRM", href: "/crm", icon: Building, description: "Closed Clients" },
        { name: "Users", href: "/users", icon: Users, description: "Manage agents" },
      ]
    : [
        { name: "My Dashboard", href: "/", icon: LayoutDashboard, description: "Sales" },
        { name: "My Reports", href: "/reports", icon: BarChart3, description: "Analytics" },
        { name: "CRM", href: "/crm", icon: Building, description: "Closed Clients" },
      ];

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-[#FDFBF7]">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-white border-r border-gray-100 transform transition-transform duration-200 ease-in-out lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center gap-3 px-6 py-5 border-b border-gray-100">
            <div className="w-10 h-10 rounded-xl bg-[#7C9082] flex items-center justify-center">
              <Camera className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-playfair font-semibold text-lg text-gray-800">
                Lightbucket
              </h1>
              <p className="text-xs text-gray-500">Productions</p>
            </div>
          </div>

          {/* Role Badge */}
          <div className="px-6 py-3 border-b border-gray-100">
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium ${
              isAdmin 
                ? "bg-purple-50 text-purple-700" 
                : "bg-blue-50 text-blue-700"
            }`}>
              {isAdmin ? <Eye className="w-3 h-3" /> : <UserCircle className="w-3 h-3" />}
              {isAdmin ? "Admin (View Only)" : "Sales Agent"}
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-6 space-y-1">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href;
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? "bg-[#7C9082] text-white shadow-sm"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`}
                  data-testid={`nav-${item.name.toLowerCase().replace(/\s/g, '-')}`}
                >
                  <item.icon className="w-5 h-5" />
                  <div>
                    <span>{item.name}</span>
                    {item.description && (
                      <p className={`text-xs ${isActive ? "text-white/70" : "text-gray-400"}`}>
                        {item.description}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </nav>

          {/* User info */}
          <div className="p-4 border-t border-gray-100">
            <div className="flex items-center gap-3 px-3 py-2">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
                isAdmin ? "bg-purple-100" : "bg-[#E09F7D]/20"
              }`}>
                <span className={`text-sm font-medium ${
                  isAdmin ? "text-purple-600" : "text-[#E09F7D]"
                }`}>
                  {user?.name?.charAt(0)?.toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800 truncate">
                  {user?.name}
                </p>
                <p className="text-xs text-gray-500 capitalize">{user?.role?.replace('_', ' ')}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="lg:pl-64">
        {/* Header */}
        <header className="sticky top-0 z-30 bg-[#FDFBF7]/80 backdrop-blur-md border-b border-gray-100">
          <div className="flex items-center justify-between px-4 py-3 lg:px-8">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 -ml-2 rounded-lg hover:bg-gray-100 lg:hidden"
              data-testid="mobile-menu-btn"
            >
              <Menu className="w-5 h-5 text-gray-600" />
            </button>

            <div className="flex-1 lg:hidden" />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="flex items-center gap-2 hover:bg-gray-100"
                  data-testid="user-menu-btn"
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    isAdmin ? "bg-purple-100" : "bg-[#7C9082]/10"
                  }`}>
                    <span className={`text-sm font-medium ${
                      isAdmin ? "text-purple-600" : "text-[#7C9082]"
                    }`}>
                      {user?.name?.charAt(0)?.toUpperCase()}
                    </span>
                  </div>
                  <span className="hidden sm:inline text-sm font-medium text-gray-700">
                    {user?.name}
                  </span>
                  <ChevronDown className="w-4 h-4 text-gray-500" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <div className="px-3 py-2">
                  <p className="text-sm font-medium text-gray-800">{user?.name}</p>
                  <p className="text-xs text-gray-500">@{user?.username}</p>
                  <p className="text-xs text-gray-400 capitalize mt-1">{user?.role?.replace('_', ' ')}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-red-600 cursor-pointer"
                  data-testid="logout-btn"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page content */}
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
};

export default Layout;
