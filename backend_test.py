#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime, timedelta

class LightbucketCRMTester:
    def __init__(self, base_url="https://album-sla-track.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.admin_user_id = None
        self.test_client_id = None
        self.test_photo_task_id = None
        self.test_video_task_id = None
        self.test_album_id = None
        self.test_user_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        
        if headers:
            test_headers.update(headers)

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {method} {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers, timeout=30)
            elif method == 'DELETE':
                response = requests.delete(url, headers=test_headers, timeout=30)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    return True, response.json() if response.content else {}
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"   Error: {error_detail}")
                except:
                    print(f"   Response: {response.text[:200]}")
                return False, {}

        except requests.exceptions.RequestException as e:
            print(f"❌ Failed - Network Error: {str(e)}")
            return False, {}
        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_seed_admin(self):
        """Test seeding admin user"""
        success, response = self.run_test(
            "Seed Admin User",
            "POST",
            "seed",
            200
        )
        return success

    def test_admin_login(self):
        """Test admin login and get token"""
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={"email": "admin@lightbucket.com", "password": "admin123"}
        )
        if success and 'token' in response:
            self.token = response['token']
            self.admin_user_id = response.get('user', {}).get('id')
            print(f"   Token obtained: {self.token[:20]}...")
            return True
        return False

    def test_get_me(self):
        """Test getting current user info"""
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "auth/me",
            200
        )
        return success

    def test_dashboard_stats(self):
        """Test dashboard statistics"""
        success, response = self.run_test(
            "Dashboard Stats",
            "GET",
            "dashboard/stats",
            200
        )
        if success:
            print(f"   Stats: {json.dumps(response, indent=2)}")
        return success

    def test_dashboard_overview(self):
        """Test dashboard overview"""
        success, response = self.run_test(
            "Dashboard Overview",
            "GET",
            "dashboard/overview",
            200
        )
        return success

    def test_create_client(self):
        """Test creating a client"""
        client_data = {
            "name": "Test Wedding Client",
            "wedding_date": "2024-12-25",
            "event_type": "Wedding",
            "phone": "+1234567890",
            "email": "test@example.com",
            "sales_person": "John Doe",
            "package_type": "Premium Package",
            "deliverables": {
                "candid_photos": True,
                "candid_film": True,
                "reels": True,
                "albums": True
            },
            "notes": "Test client for CRM testing"
        }
        
        success, response = self.run_test(
            "Create Client",
            "POST",
            "clients",
            200,
            data=client_data
        )
        
        if success and 'id' in response:
            self.test_client_id = response['id']
            print(f"   Client ID: {self.test_client_id}")
        return success

    def test_get_clients(self):
        """Test getting all clients"""
        success, response = self.run_test(
            "Get All Clients",
            "GET",
            "clients",
            200
        )
        if success:
            print(f"   Found {len(response)} clients")
        return success

    def test_get_client_detail(self):
        """Test getting client details"""
        if not self.test_client_id:
            print("❌ Skipped - No test client ID available")
            return False
            
        success, response = self.run_test(
            "Get Client Detail",
            "GET",
            f"clients/{self.test_client_id}",
            200
        )
        return success

    def test_get_editors(self):
        """Test getting editors for assignments"""
        success, response = self.run_test(
            "Get Editors",
            "GET",
            "users/editors",
            200
        )
        return success

    def test_create_photo_task(self):
        """Test creating a photo task"""
        if not self.test_client_id:
            print("❌ Skipped - No test client ID available")
            return False
            
        task_data = {
            "client_id": self.test_client_id,
            "total_photos_shot": 500,
            "photos_selected": 100,
            "delivery_deadline": (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d"),
            "notes": "Test photo editing task"
        }
        
        success, response = self.run_test(
            "Create Photo Task",
            "POST",
            "photo-tasks",
            200,
            data=task_data
        )
        
        if success and 'id' in response:
            self.test_photo_task_id = response['id']
            print(f"   Photo Task ID: {self.test_photo_task_id}")
        return success

    def test_get_photo_tasks(self):
        """Test getting photo tasks"""
        success, response = self.run_test(
            "Get Photo Tasks",
            "GET",
            "photo-tasks",
            200
        )
        if success:
            print(f"   Found {len(response)} photo tasks")
        return success

    def test_update_photo_task(self):
        """Test updating photo task status"""
        if not self.test_photo_task_id:
            print("❌ Skipped - No test photo task ID available")
            return False
            
        success, response = self.run_test(
            "Update Photo Task Status",
            "PUT",
            f"photo-tasks/{self.test_photo_task_id}",
            200,
            data={"status": "in_progress"}
        )
        return success

    def test_create_video_task(self):
        """Test creating a video task"""
        if not self.test_client_id:
            print("❌ Skipped - No test client ID available")
            return False
            
        task_data = {
            "client_id": self.test_client_id,
            "video_type": "film",
            "delivery_deadline": (datetime.now() + timedelta(days=60)).strftime("%Y-%m-%d"),
            "notes": "Test video editing task"
        }
        
        success, response = self.run_test(
            "Create Video Task",
            "POST",
            "video-tasks",
            200,
            data=task_data
        )
        
        if success and 'id' in response:
            self.test_video_task_id = response['id']
            print(f"   Video Task ID: {self.test_video_task_id}")
        return success

    def test_get_video_tasks(self):
        """Test getting video tasks"""
        success, response = self.run_test(
            "Get Video Tasks",
            "GET",
            "video-tasks",
            200
        )
        if success:
            print(f"   Found {len(response)} video tasks")
        return success

    def test_create_album(self):
        """Test creating an album"""
        if not self.test_client_id:
            print("❌ Skipped - No test client ID available")
            return False
            
        album_data = {
            "client_id": self.test_client_id,
            "album_type": "Premium",
            "album_size": "12x36",
            "pages": 40,
            "notes": "Test album creation"
        }
        
        success, response = self.run_test(
            "Create Album",
            "POST",
            "albums",
            200,
            data=album_data
        )
        
        if success and 'id' in response:
            self.test_album_id = response['id']
            print(f"   Album ID: {self.test_album_id}")
        return success

    def test_get_albums(self):
        """Test getting albums"""
        success, response = self.run_test(
            "Get Albums",
            "GET",
            "albums",
            200
        )
        if success:
            print(f"   Found {len(response)} albums")
        return success

    def test_get_hdd_records(self):
        """Test getting HDD records"""
        success, response = self.run_test(
            "Get HDD Records",
            "GET",
            "hdd-records",
            200
        )
        if success:
            print(f"   Found {len(response)} HDD records")
        return success

    def test_get_notifications(self):
        """Test getting notifications"""
        success, response = self.run_test(
            "Get Notifications",
            "GET",
            "notifications",
            200
        )
        if success:
            print(f"   Found {len(response)} notifications")
        return success

    def test_create_user(self):
        """Test creating a new user"""
        user_data = {
            "name": "Test Photo Editor",
            "email": "test.editor@lightbucket.com",
            "password": "testpass123",
            "role": "photo_editor",
            "phone": "+1987654321"
        }
        
        success, response = self.run_test(
            "Create User",
            "POST",
            "users",
            200,
            data=user_data
        )
        
        if success and 'id' in response:
            self.test_user_id = response['id']
            print(f"   User ID: {self.test_user_id}")
        return success

    def test_get_users(self):
        """Test getting all users"""
        success, response = self.run_test(
            "Get All Users",
            "GET",
            "users",
            200
        )
        if success:
            print(f"   Found {len(response)} users")
        return success

    def test_reports_editor_productivity(self):
        """Test editor productivity report"""
        success, response = self.run_test(
            "Editor Productivity Report",
            "GET",
            "reports/editor-productivity",
            200
        )
        if success:
            print(f"   Found {len(response)} editor records")
        return success

    def test_reports_sla_summary(self):
        """Test SLA summary report"""
        success, response = self.run_test(
            "SLA Summary Report",
            "GET",
            "reports/sla-summary",
            200
        )
        if success:
            print(f"   SLA Summary: {json.dumps(response, indent=2)}")
        return success

    def run_all_tests(self):
        """Run all backend API tests"""
        print("🚀 Starting Lightbucket CRM Backend API Tests")
        print("=" * 60)
        
        # Authentication Tests
        print("\n📋 AUTHENTICATION TESTS")
        self.test_seed_admin()
        if not self.test_admin_login():
            print("❌ Cannot proceed without authentication")
            return False
        self.test_get_me()
        
        # Dashboard Tests
        print("\n📊 DASHBOARD TESTS")
        self.test_dashboard_stats()
        self.test_dashboard_overview()
        
        # Client Management Tests
        print("\n👥 CLIENT MANAGEMENT TESTS")
        self.test_create_client()
        self.test_get_clients()
        self.test_get_client_detail()
        
        # Task Management Tests
        print("\n📸 PHOTO TASK TESTS")
        self.test_get_editors()
        self.test_create_photo_task()
        self.test_get_photo_tasks()
        self.test_update_photo_task()
        
        print("\n🎬 VIDEO TASK TESTS")
        self.test_create_video_task()
        self.test_get_video_tasks()
        
        print("\n📖 ALBUM TESTS")
        self.test_create_album()
        self.test_get_albums()
        
        # HDD Management Tests
        print("\n💾 HDD MANAGEMENT TESTS")
        self.test_get_hdd_records()
        
        # Notification Tests
        print("\n🔔 NOTIFICATION TESTS")
        self.test_get_notifications()
        
        # User Management Tests
        print("\n👤 USER MANAGEMENT TESTS")
        self.test_create_user()
        self.test_get_users()
        
        # Reports Tests
        print("\n📈 REPORTS TESTS")
        self.test_reports_editor_productivity()
        self.test_reports_sla_summary()
        
        # Print Results
        print("\n" + "=" * 60)
        print(f"📊 BACKEND TEST RESULTS")
        print(f"Tests Run: {self.tests_run}")
        print(f"Tests Passed: {self.tests_passed}")
        print(f"Tests Failed: {self.tests_run - self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run*100):.1f}%")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All backend tests passed!")
            return True
        else:
            print("⚠️  Some backend tests failed")
            return False

def main():
    tester = LightbucketCRMTester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())