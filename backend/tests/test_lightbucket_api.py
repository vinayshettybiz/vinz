"""
Lightbucket Productions API Tests
Tests for User Management, Reports, and Authentication
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://event-resource-mgmt.preview.emergentagent.com').rstrip('/')

class TestAuthentication:
    """Authentication endpoint tests"""
    
    def test_admin_login_success(self):
        """Test admin login with correct credentials"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert data["user"]["role"] == "admin"
        assert data["user"]["username"] == "admin"
    
    def test_login_invalid_credentials(self):
        """Test login with invalid credentials"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "invalid",
            "password": "wrongpass"
        })
        assert response.status_code == 401
    
    def test_sales_agent_login_success(self):
        """Test sales agent login"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "testagent",
            "password": "test123"
        })
        assert response.status_code == 200
        data = response.json()
        assert data["user"]["role"] == "sales_agent"


class TestUserManagement:
    """User Management endpoint tests"""
    
    @pytest.fixture
    def admin_token(self):
        """Get admin authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        return response.json()["access_token"]
    
    def test_get_users_list(self, admin_token):
        """Test getting list of users - should include sales agents"""
        response = requests.get(
            f"{BASE_URL}/api/users",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        users = response.json()
        assert isinstance(users, list)
        assert len(users) > 0
        
        # Verify user structure
        for user in users:
            assert "id" in user
            assert "username" in user
            assert "name" in user
            assert "role" in user
    
    def test_get_users_includes_sales_agents(self, admin_token):
        """Test that users list includes sales agents"""
        response = requests.get(
            f"{BASE_URL}/api/users",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        users = response.json()
        sales_agents = [u for u in users if u["role"] == "sales_agent"]
        assert len(sales_agents) > 0, "Should have at least one sales agent"
    
    def test_create_sales_agent(self, admin_token):
        """Test creating a new sales agent"""
        import uuid
        unique_username = f"TEST_agent_{uuid.uuid4().hex[:8]}"
        
        response = requests.post(
            f"{BASE_URL}/api/users",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={
                "username": unique_username,
                "password": "testpass123",
                "name": "Test Agent",
                "role": "sales_agent",
                "commission_type": "percentage",
                "commission_percentage": 2
            }
        )
        assert response.status_code == 200
        data = response.json()
        assert data["username"] == unique_username
        assert data["role"] == "sales_agent"
        assert data["commission_type"] == "percentage"
        assert data["commission_percentage"] == 2


class TestReportsEndpoints:
    """Reports endpoint tests"""
    
    @pytest.fixture
    def admin_token(self):
        """Get admin authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        return response.json()["access_token"]
    
    @pytest.fixture
    def agent_token(self):
        """Get sales agent authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "testagent",
            "password": "test123"
        })
        return response.json()["access_token"]
    
    def test_event_sales_report_admin(self, admin_token):
        """Test event-based sales report for admin"""
        response = requests.get(
            f"{BASE_URL}/api/reports/event-sales",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["report_type"] == "Event-Based Sales"
        assert "totals" in data
        assert "monthly_breakdown" in data
    
    def test_event_sales_report_agent(self, agent_token):
        """Test event-based sales report for sales agent (their own data)"""
        response = requests.get(
            f"{BASE_URL}/api/reports/event-sales",
            headers={"Authorization": f"Bearer {agent_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["report_type"] == "Event-Based Sales"
    
    def test_cash_flow_report_admin(self, admin_token):
        """Test cash flow report for admin"""
        response = requests.get(
            f"{BASE_URL}/api/reports/cash-flow",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["report_type"] == "Cash Flow (Payments Received)"
        assert "current_month_breakdown" in data
    
    def test_cash_flow_report_agent(self, agent_token):
        """Test cash flow report for sales agent"""
        response = requests.get(
            f"{BASE_URL}/api/reports/cash-flow",
            headers={"Authorization": f"Bearer {agent_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["report_type"] == "Cash Flow (Payments Received)"
    
    def test_advances_report_admin(self, admin_token):
        """Test advances report for admin"""
        response = requests.get(
            f"{BASE_URL}/api/reports/advances",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["report_type"] == "Advance Tracking"
        assert "current_month_summary" in data
    
    def test_advances_report_agent(self, agent_token):
        """Test advances report for sales agent"""
        response = requests.get(
            f"{BASE_URL}/api/reports/advances",
            headers={"Authorization": f"Bearer {agent_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert data["report_type"] == "Advance Tracking"
    
    def test_dashboard_widgets(self, admin_token):
        """Test dashboard widgets endpoint"""
        response = requests.get(
            f"{BASE_URL}/api/reports/dashboard-widgets",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "event_based_widgets" in data
        assert "cash_flow_widgets" in data
        assert "outstanding_widget" in data


class TestAgentPerformance:
    """Agent performance endpoint tests (admin only)"""
    
    @pytest.fixture
    def admin_token(self):
        """Get admin authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        return response.json()["access_token"]
    
    def test_agent_performance_report(self, admin_token):
        """Test agent performance report"""
        response = requests.get(
            f"{BASE_URL}/api/reports/agent-performance",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        
        # Verify structure if data exists
        if len(data) > 0:
            agent = data[0]
            assert "agent_id" in agent
            assert "agent_name" in agent
            assert "leads_generated" in agent
            assert "deals_closed" in agent


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
