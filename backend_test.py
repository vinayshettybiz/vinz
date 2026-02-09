import requests
import sys
import json
from datetime import datetime

class LightbucketAPITester:
    def __init__(self, base_url="https://event-resource-mgmt.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.admin_user = None
        self.test_client_id = None
        self.test_agent_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        
        if headers:
            test_headers.update(headers)

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers, timeout=10)
            elif method == 'DELETE':
                response = requests.delete(url, headers=test_headers, timeout=10)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    return success, response.json()
                except:
                    return success, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {error_data}")
                except:
                    print(f"   Response: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_health_check(self):
        """Test API health"""
        return self.run_test("Health Check", "GET", "", 200)

    def test_seed_admin(self):
        """Test seeding admin user"""
        return self.run_test("Seed Admin User", "POST", "seed", 200)

    def test_login(self, username="admin", password="admin123"):
        """Test login and get token"""
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={"username": username, "password": password}
        )
        if success and 'access_token' in response:
            self.token = response['access_token']
            self.admin_user = response['user']
            print(f"   Logged in as: {self.admin_user['name']} ({self.admin_user['role']})")
            return True
        return False

    def test_sales_agent_login(self, username, password="agent123"):
        """Test sales agent login and get token"""
        success, response = self.run_test(
            "Sales Agent Login",
            "POST",
            "auth/login",
            200,
            data={"username": username, "password": password}
        )
        if success and 'access_token' in response:
            self.token = response['access_token']
            self.agent_user = response['user']
            print(f"   Logged in as: {self.agent_user['name']} ({self.agent_user['role']})")
            print(f"   Commission: {self.agent_user.get('commission_type', 'none')} - {self.agent_user.get('commission_percentage', 0)}%")
            return True
        return False

    def test_get_me(self):
        """Test get current user"""
        return self.run_test("Get Current User", "GET", "auth/me", 200)

    def test_get_users(self):
        """Test get all users"""
        success, response = self.run_test("Get Users", "GET", "users", 200)
        if success:
            print(f"   Found {len(response)} users")
        return success

    def test_create_sales_agent(self):
        """Test creating a sales agent with commission"""
        timestamp = datetime.now().strftime('%H%M%S')
        agent_data = {
            "name": f"Test Agent {timestamp}",
            "username": f"agent{timestamp}",
            "password": "agent123",
            "role": "sales_agent",
            "commission_type": "percentage",
            "commission_percentage": 2.0
        }
        success, response = self.run_test(
            "Create Sales Agent with Commission",
            "POST",
            "users",
            200,  # Backend returns 200, not 201
            data=agent_data
        )
        if success:
            self.test_agent_id = response['id']
            print(f"   Created agent: {response['name']} (ID: {self.test_agent_id})")
            print(f"   Commission: {response['commission_percentage']}%")
        return success

    def test_admin_cannot_create_client(self):
        """Test that admin cannot create clients (should get 403)"""
        client_data = {
            "customer_name": "Test Customer",
            "event_date": "2024-12-25",
            "events": "Wedding",
            "location": "Mumbai",
            "email": f"customer_{datetime.now().strftime('%H%M%S')}@example.com",
            "phone": "+91 9876543210",
            "quoted_amount": 500000,
            "gst_applicable_amount": 200000,
            "lead_source": "Instagram",
            "status": "Potential"
        }
        success, response = self.run_test(
            "Admin Cannot Create Client (403 Expected)",
            "POST",
            "clients",
            403,  # Expecting 403 Forbidden
            data=client_data
        )
        return success

    def test_sales_agent_cannot_access_reports(self):
        """Test that sales agent cannot access admin reports (should get 403)"""
        success, response = self.run_test(
            "Sales Agent Cannot Access Monthly Sales (403 Expected)",
            "GET",
            "reports/monthly-sales",
            403,  # Expecting 403 Forbidden
        )
        return success

    def test_sales_agent_cannot_create_users(self):
        """Test that sales agent cannot create users (should get 403)"""
        agent_data = {
            "name": "Unauthorized Agent",
            "email": "unauthorized@lightbucket.com",
            "password": "test123",
            "role": "sales_agent",
            "commission_type": "percentage",
            "commission_percentage": 1.0
        }
        success, response = self.run_test(
            "Sales Agent Cannot Create Users (403 Expected)",
            "POST",
            "users",
            403,  # Expecting 403 Forbidden
            data=agent_data
        )
        return success

    def test_sales_agent_create_client(self):
        """Test sales agent creating a client"""
        client_data = {
            "customer_name": "Agent Test Customer",
            "event_date": "2024-12-25",
            "events": "Wedding",
            "location": "Mumbai",
            "email": f"agent_customer_{datetime.now().strftime('%H%M%S')}@example.com",
            "phone": "+91 9876543210",
            "quoted_amount": 500000,
            "gst_applicable_amount": 200000,
            "lead_source": "Instagram",
            "status": "Potential"
        }
        success, response = self.run_test(
            "Sales Agent Create Client",
            "POST",
            "clients",
            200,  # Backend returns 200, not 201
            data=client_data
        )
        if success:
            self.test_client_id = response['id']
            print(f"   Created client: {response['customer_name']} (ID: {self.test_client_id})")
            print(f"   Assigned to: {response['sales_agent_name']}")
            print(f"   GST Amount: ₹{response['gst_amount']}")
            print(f"   Balance: ₹{response['balance_amount']}")
        return success

    def test_get_clients(self):
        """Test getting all clients"""
        success, response = self.run_test("Get All Clients", "GET", "clients", 200)
        if success:
            print(f"   Found {len(response)} clients")
        return success

    def test_get_clients_by_status(self):
        """Test getting clients by status"""
        statuses = ["Potential", "Closed", "Lost"]
        all_passed = True
        
        for status in statuses:
            success, response = self.run_test(
                f"Get {status} Clients",
                "GET",
                f"clients?status={status}",
                200
            )
            if success:
                print(f"   Found {len(response)} {status.lower()} clients")
            all_passed = all_passed and success
        
        return all_passed

    def test_get_client_detail(self):
        """Test getting client details"""
        if not self.test_client_id:
            print("❌ No test client ID available")
            return False
        
        return self.run_test(
            "Get Client Detail",
            "GET",
            f"clients/{self.test_client_id}",
            200
        )

    def test_update_client(self):
        """Test updating client"""
        if not self.test_client_id:
            print("❌ No test client ID available")
            return False
        
        update_data = {
            "status": "Closed",
            "quoted_amount": 550000
        }
        return self.run_test(
            "Update Client",
            "PUT",
            f"clients/{self.test_client_id}",
            200,
            data=update_data
        )

    def test_add_payment(self):
        """Test adding payment to client"""
        if not self.test_client_id:
            print("❌ No test client ID available")
            return False
        
        payment_data = {
            "client_id": self.test_client_id,
            "payment_stage": "Advance",
            "amount_received": 100000,
            "mode_of_payment": "UPI",
            "account_received_in": "HDFC",
            "date_received": "2024-01-15"
        }
        return self.run_test(
            "Add Payment",
            "POST",
            "payments",
            200,
            data=payment_data
        )

    def test_get_payments(self):
        """Test getting client payments"""
        if not self.test_client_id:
            print("❌ No test client ID available")
            return False
        
        success, response = self.run_test(
            "Get Client Payments",
            "GET",
            f"payments/{self.test_client_id}",
            200
        )
        if success:
            print(f"   Found {len(response)} payments")
        return success

    def test_add_addon(self):
        """Test adding add-on to client"""
        if not self.test_client_id:
            print("❌ No test client ID available")
            return False
        
        addon_data = {
            "client_id": self.test_client_id,
            "addon_type": "Drone",
            "cost": 25000,
            "gst_applicable": True,
            "added_date": "2024-01-20"
        }
        success, response = self.run_test(
            "Add Add-on",
            "POST",
            "addons",
            200,
            data=addon_data
        )
        if success:
            print(f"   Add-on cost: ₹{response['cost']}")
            print(f"   GST: ₹{response['gst_amount']}")
            print(f"   Total: ₹{response['total_cost']}")
        return success

    def test_get_addons(self):
        """Test getting client add-ons"""
        if not self.test_client_id:
            print("❌ No test client ID available")
            return False
        
        success, response = self.run_test(
            "Get Client Add-ons",
            "GET",
            f"addons/{self.test_client_id}",
            200
        )
        if success:
            print(f"   Found {len(response)} add-ons")
        return success

    def test_reports_summary(self):
        """Test reports summary"""
        success, response = self.run_test(
            "Reports Summary",
            "GET",
            "reports/summary",
            200
        )
        if success:
            print(f"   Total Collection: ₹{response.get('total_collection', 0)}")
            print(f"   Net Revenue: ₹{response.get('net_revenue', 0)}")
            print(f"   Total Clients: {response.get('total_clients', 0)}")
        return success

    def test_monthly_sales(self):
        """Test monthly sales report"""
        success, response = self.run_test(
            "Monthly Sales Report",
            "GET",
            "reports/monthly-sales",
            200
        )
        if success:
            print(f"   Monthly data points: {len(response)}")
        return success

    def test_agent_performance(self):
        """Test agent performance report"""
        success, response = self.run_test(
            "Agent Performance Report",
            "GET",
            "reports/agent-performance",
            200
        )
        if success:
            print(f"   Agent performance records: {len(response)}")
        return success

    def test_lead_sources(self):
        """Test lead sources report"""
        success, response = self.run_test(
            "Lead Sources Report",
            "GET",
            "reports/lead-sources",
            200
        )
        if success:
            print(f"   Lead source records: {len(response)}")
        return success

    def test_gst_calculation(self):
        """Test GST calculation accuracy"""
        if not self.test_client_id:
            print("❌ No test client ID available")
            return False
        
        success, response = self.run_test(
            "Verify GST Calculation",
            "GET",
            f"clients/{self.test_client_id}",
            200
        )
        
        if success:
            gst_applicable = response.get('gst_applicable_amount', 0)
            gst_amount = response.get('gst_amount', 0)
            expected_gst = gst_applicable * 0.18
            
            print(f"   GST Applicable Amount: ₹{gst_applicable}")
            print(f"   Calculated GST: ₹{gst_amount}")
            print(f"   Expected GST (18%): ₹{expected_gst}")
            
            if abs(gst_amount - expected_gst) < 0.01:
                print("✅ GST calculation is correct")
                return True
            else:
                print("❌ GST calculation is incorrect")
                return False
        
        return False

    def test_commission_calculation(self):
        """Test commission calculation for sales agents"""
        success, response = self.run_test(
            "Commission Summary Report",
            "GET",
            "reports/commission-summary",
            200
        )
        
        if success:
            total_liability = response.get('total_commission_liability', 0)
            agent_commissions = response.get('agent_commissions', [])
            
            print(f"   Total Commission Liability: ₹{total_liability}")
            print(f"   Agent Commission Records: {len(agent_commissions)}")
            
            for agent in agent_commissions:
                if agent.get('commission_type') == 'percentage':
                    print(f"   Agent: {agent['agent_name']}")
                    print(f"   Rate: {agent['commission_percentage']}%")
                    print(f"   Net Received: ₹{agent['net_received']}")
                    print(f"   Commission: ₹{agent['commission_earned']}")
                    
                    # Verify calculation: Commission = Percentage × Net Received
                    expected = agent['net_received'] * (agent['commission_percentage'] / 100)
                    actual = agent['commission_earned']
                    if abs(expected - actual) < 0.01:
                        print("   ✅ Commission calculation correct")
                    else:
                        print(f"   ❌ Commission calculation incorrect: expected {expected}, got {actual}")
                        return False
            
            return True
        
        return False
def main():
    print("🚀 Starting Lightbucket Sales Dashboard API Tests")
    print("=" * 60)
    
    tester = LightbucketAPITester()
    
    # Test sequence
    tests = [
        ("Health Check", tester.test_health_check),
        ("Seed Admin", tester.test_seed_admin),
        ("Admin Login", tester.test_login),
        ("Get Current User", tester.test_get_me),
        ("Get Users", tester.test_get_users),
        ("Create Sales Agent with Commission", tester.test_create_sales_agent),
        ("Admin Cannot Create Client", tester.test_admin_cannot_create_client),
        ("Get All Clients", tester.test_get_clients),
        ("Get Clients by Status", tester.test_get_clients_by_status),
        ("Reports Summary", tester.test_reports_summary),
        ("Monthly Sales", tester.test_monthly_sales),
        ("Agent Performance", tester.test_agent_performance),
        ("Lead Sources", tester.test_lead_sources),
        ("Commission Calculation", tester.test_commission_calculation),
    ]
    
    failed_tests = []
    
    # First test as Admin
    print("\n🔐 TESTING AS ADMIN (View-Only Role)")
    print("=" * 60)
    
    for test_name, test_func in tests:
        try:
            if not test_func():
                failed_tests.append(f"Admin: {test_name}")
        except Exception as e:
            print(f"❌ {test_name} - Exception: {str(e)}")
            failed_tests.append(f"Admin: {test_name}")
    
    # Get the created agent's username for sales agent testing
    agent_username = None
    if tester.test_agent_id:
        try:
            success, users_response = tester.run_test("Get Users for Agent Username", "GET", "users", 200)
            if success:
                for user in users_response:
                    if user['id'] == tester.test_agent_id:
                        agent_username = user['username']
                        break
        except:
            pass
    
    # Second test as Sales Agent (if we have an agent)
    if agent_username:
        print(f"\n🔐 TESTING AS SALES AGENT (Operational Role)")
        print("=" * 60)
        
        # Login as sales agent
        if tester.test_sales_agent_login(agent_username):
            # Sales agent specific tests
            sales_agent_tests = [
                ("Sales Agent Cannot Access Reports", tester.test_sales_agent_cannot_access_reports),
                ("Sales Agent Cannot Create Users", tester.test_sales_agent_cannot_create_users),
                ("Sales Agent Create Client", tester.test_sales_agent_create_client),
                ("Get Client Detail", tester.test_get_client_detail),
                ("Update Client", tester.test_update_client),
                ("Add Payment", tester.test_add_payment),
                ("Get Payments", tester.test_get_payments),
                ("Add Add-on", tester.test_add_addon),
                ("Get Add-ons", tester.test_get_addons),
                ("GST Calculation", tester.test_gst_calculation),
            ]
            
            for test_name, test_func in sales_agent_tests:
                try:
                    if not test_func():
                        failed_tests.append(f"Sales Agent: {test_name}")
                except Exception as e:
                    print(f"❌ {test_name} - Exception: {str(e)}")
                    failed_tests.append(f"Sales Agent: {test_name}")
        else:
            failed_tests.append("Sales Agent: Login Failed")
    else:
        print("\n⚠️  Skipping Sales Agent tests - no agent created")
        failed_tests.append("Sales Agent: No agent available for testing")
    
    # Print results
    print("\n" + "=" * 60)
    print(f"📊 Test Results: {tester.tests_passed}/{tester.tests_run} passed")
    
    if failed_tests:
        print(f"\n❌ Failed Tests ({len(failed_tests)}):")
        for test in failed_tests:
            print(f"   - {test}")
    else:
        print("\n🎉 All tests passed!")
    
    success_rate = (tester.tests_passed / tester.tests_run * 100) if tester.tests_run > 0 else 0
    print(f"\n📈 Success Rate: {success_rate:.1f}%")
    
    return 0 if len(failed_tests) == 0 else 1

if __name__ == "__main__":
    sys.exit(main())