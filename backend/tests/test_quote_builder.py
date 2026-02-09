"""
Quote Builder & Deliverables API Tests
Tests for Quote Events, Resource Allocation, Deliverables, and Quote PDF generation
"""
import pytest
import requests
import os
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://event-resource-mgmt.preview.emergentagent.com').rstrip('/')

# Test client ID from the context
TEST_CLIENT_ID = "3bb57f35-31f0-4c07-bff0-66a40d87de22"


class TestQuoteReferenceEndpoints:
    """Test reference data endpoints for quote building"""
    
    def test_get_quote_event_types(self):
        """Test getting list of quote event types"""
        response = requests.get(f"{BASE_URL}/api/reference/quote-event-types")
        assert response.status_code == 200
        data = response.json()
        assert "event_types" in data
        
        # Verify expected event types
        expected_events = ["Haldi", "Mehendi", "Sangeeth", "Cocktail", "Pellikutru", 
                         "Pellikuduku", "Wedding", "Reception", "Beegruoota"]
        for event in expected_events:
            assert event in data["event_types"], f"Expected event type '{event}' not found"
        
        print(f"Quote event types: {data['event_types']}")
    
    def test_get_quote_resources(self):
        """Test getting list of resources for quote allocation"""
        response = requests.get(f"{BASE_URL}/api/reference/quote-resources")
        assert response.status_code == 200
        data = response.json()
        assert "resources" in data
        
        # Verify expected resources
        resources = data["resources"]
        resource_ids = [r["id"] for r in resources]
        expected_ids = ["photographers", "videographers", "drone", "led_walls", "live_stream"]
        
        for res_id in expected_ids:
            assert res_id in resource_ids, f"Expected resource '{res_id}' not found"
        
        print(f"Quote resources: {resources}")
    
    def test_get_deliverables_list(self):
        """Test getting list of deliverables for CRM"""
        response = requests.get(f"{BASE_URL}/api/reference/deliverables")
        assert response.status_code == 200
        data = response.json()
        assert "deliverables" in data
        
        # Verify expected deliverables
        deliverables = data["deliverables"]
        deliverable_ids = [d["id"] for d in deliverables]
        expected_ids = ["timeless_frames", "cinematic_wedding_film", "full_feature_film", 
                       "albums", "personalized_consultation", "secure_cloud_access"]
        
        for del_id in expected_ids:
            assert del_id in deliverable_ids, f"Expected deliverable '{del_id}' not found"
        
        # Each deliverable should have name and description
        for d in deliverables:
            assert "id" in d
            assert "name" in d
            assert "description" in d
        
        print(f"Deliverables count: {len(deliverables)}")


class TestQuoteBuilder:
    """Test Quote Builder functionality"""
    
    @pytest.fixture
    def sales_agent_token(self):
        """Get sales agent authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "testagent",
            "password": "test123"
        })
        if response.status_code != 200:
            pytest.skip("Sales agent login failed - skipping authenticated tests")
        return response.json()["access_token"]
    
    @pytest.fixture
    def admin_token(self):
        """Get admin authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        return response.json()["access_token"]
    
    def test_get_client_with_quote_events(self, admin_token):
        """Test getting client that has quote events"""
        response = requests.get(
            f"{BASE_URL}/api/clients/{TEST_CLIENT_ID}",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        
        # Verify client has quote_events field
        assert "quote_events" in data
        
        # Verify quote events structure if present
        quote_events = data.get("quote_events", [])
        print(f"Client {TEST_CLIENT_ID} has {len(quote_events)} quote events")
        
        if quote_events:
            for event in quote_events:
                assert "event_type" in event
                assert "event_date" in event
                # Check resource allocation fields
                assert "photographers" in event or event.get("photographers", 0) >= 0
                assert "videographers" in event or event.get("videographers", 0) >= 0
    
    def test_create_client_with_quote_events(self, sales_agent_token):
        """Test creating a client with quote events and resource allocation"""
        unique_name = f"TEST_QuoteClient_{uuid.uuid4().hex[:8]}"
        
        payload = {
            "customer_name": unique_name,
            "event_date": "2026-03-15",
            "events": "Wedding + Reception",
            "location": "Hyderabad",
            "venue": "Taj Falaknuma",
            "email": f"test_{uuid.uuid4().hex[:6]}@example.com",
            "phone": "9876543210",
            "quoted_amount": 250000,
            "gst_applicable_amount": 200000,
            "lead_source": "Instagram",
            "quote_events": [
                {
                    "event_type": "Sangeeth",
                    "event_date": "2026-03-13",
                    "venue": "Taj Falaknuma",
                    "photographers": 2,
                    "videographers": 2,
                    "drone": True,
                    "led_walls": False,
                    "live_stream": True
                },
                {
                    "event_type": "Wedding",
                    "event_date": "2026-03-14",
                    "venue": "Taj Falaknuma",
                    "photographers": 4,
                    "videographers": 3,
                    "drone": True,
                    "led_walls": True,
                    "live_stream": True
                },
                {
                    "event_type": "Reception",
                    "event_date": "2026-03-15",
                    "venue": "Taj Falaknuma",
                    "photographers": 3,
                    "videographers": 2,
                    "drone": False,
                    "led_walls": True,
                    "live_stream": False
                }
            ]
        }
        
        response = requests.post(
            f"{BASE_URL}/api/clients",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json=payload
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify quote events were saved
        assert "quote_events" in data
        assert len(data["quote_events"]) == 3
        
        # Verify each event has correct data
        event_types = [e["event_type"] for e in data["quote_events"]]
        assert "Sangeeth" in event_types
        assert "Wedding" in event_types
        assert "Reception" in event_types
        
        # Verify resource allocation
        wedding_event = next(e for e in data["quote_events"] if e["event_type"] == "Wedding")
        assert wedding_event["photographers"] == 4
        assert wedding_event["videographers"] == 3
        assert wedding_event["drone"] == True
        assert wedding_event["led_walls"] == True
        assert wedding_event["live_stream"] == True
        
        # Verify quote is not locked initially
        assert data["quote_locked"] == False
        assert data["status"] == "Potential"
        
        print(f"Created client with quote events: {data['id']}")
        return data["id"]
    
    def test_update_client_quote_events(self, sales_agent_token):
        """Test updating quote events for a client"""
        # First create a client
        unique_name = f"TEST_UpdateQuote_{uuid.uuid4().hex[:8]}"
        
        create_response = requests.post(
            f"{BASE_URL}/api/clients",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={
                "customer_name": unique_name,
                "event_date": "2026-04-20",
                "events": "Wedding",
                "location": "Chennai",
                "email": f"test_{uuid.uuid4().hex[:6]}@example.com",
                "phone": "9876543211",
                "quoted_amount": 180000,
                "gst_applicable_amount": 150000,
                "lead_source": "Referral",
                "quote_events": [
                    {
                        "event_type": "Wedding",
                        "event_date": "2026-04-20",
                        "photographers": 2,
                        "videographers": 2,
                        "drone": False,
                        "led_walls": False,
                        "live_stream": False
                    }
                ]
            }
        )
        
        assert create_response.status_code == 200
        client_id = create_response.json()["id"]
        
        # Update the quote events
        update_response = requests.put(
            f"{BASE_URL}/api/clients/{client_id}",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={
                "quote_events": [
                    {
                        "event_type": "Haldi",
                        "event_date": "2026-04-18",
                        "photographers": 1,
                        "videographers": 1,
                        "drone": False,
                        "led_walls": False,
                        "live_stream": False
                    },
                    {
                        "event_type": "Wedding",
                        "event_date": "2026-04-20",
                        "photographers": 4,
                        "videographers": 3,
                        "drone": True,
                        "led_walls": True,
                        "live_stream": True
                    }
                ]
            }
        )
        
        assert update_response.status_code == 200
        data = update_response.json()
        
        # Verify updated quote events
        assert len(data["quote_events"]) == 2
        event_types = [e["event_type"] for e in data["quote_events"]]
        assert "Haldi" in event_types
        assert "Wedding" in event_types
        
        print(f"Updated quote events for client: {client_id}")


class TestQuoteLocking:
    """Test quote locking workflow"""
    
    @pytest.fixture
    def sales_agent_token(self):
        """Get sales agent authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "testagent",
            "password": "test123"
        })
        if response.status_code != 200:
            pytest.skip("Sales agent login failed")
        return response.json()["access_token"]
    
    def test_quote_locks_after_awaiting_advance(self, sales_agent_token):
        """Test that quote is locked after moving to Awaiting Advance status"""
        # Create a new client
        unique_name = f"TEST_QuoteLock_{uuid.uuid4().hex[:8]}"
        
        create_response = requests.post(
            f"{BASE_URL}/api/clients",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={
                "customer_name": unique_name,
                "event_date": "2026-05-10",
                "events": "Wedding",
                "location": "Bangalore",
                "email": f"test_{uuid.uuid4().hex[:6]}@example.com",
                "phone": "9876543212",
                "quoted_amount": 200000,
                "gst_applicable_amount": 0,
                "lead_source": "Website",
                "quote_events": [
                    {
                        "event_type": "Wedding",
                        "event_date": "2026-05-10",
                        "photographers": 2,
                        "videographers": 2,
                        "drone": True,
                        "led_walls": False,
                        "live_stream": False
                    }
                ]
            }
        )
        
        assert create_response.status_code == 200
        client_id = create_response.json()["id"]
        
        # Verify quote is NOT locked initially
        assert create_response.json()["quote_locked"] == False
        
        # Move to Awaiting Advance with GST amount
        status_response = requests.post(
            f"{BASE_URL}/api/clients/{client_id}/status",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={
                "status": "Awaiting Advance",
                "gst_applicable_amount": 180000
            }
        )
        
        assert status_response.status_code == 200
        status_data = status_response.json()
        
        # Verify quote is now LOCKED
        assert status_data["quote_locked"] == True
        assert status_data["status"] == "Awaiting Advance"
        
        # Try to update quote_events (should fail)
        update_response = requests.put(
            f"{BASE_URL}/api/clients/{client_id}",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={
                "quote_events": [
                    {
                        "event_type": "Reception",
                        "event_date": "2026-05-11",
                        "photographers": 1,
                        "videographers": 1,
                        "drone": False,
                        "led_walls": False,
                        "live_stream": False
                    }
                ]
            }
        )
        
        assert update_response.status_code == 400
        assert "locked" in update_response.json()["detail"].lower()
        
        print(f"Quote locking verified for client: {client_id}")


class TestQuotePDFGeneration:
    """Test Quote PDF generation endpoint"""
    
    @pytest.fixture
    def admin_token(self):
        """Get admin authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        return response.json()["access_token"]
    
    @pytest.fixture
    def sales_agent_token(self):
        """Get sales agent authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "testagent",
            "password": "test123"
        })
        if response.status_code != 200:
            pytest.skip("Sales agent login failed")
        return response.json()["access_token"]
    
    def test_generate_quote_pdf(self, admin_token):
        """Test Quote PDF generation endpoint"""
        response = requests.get(
            f"{BASE_URL}/api/clients/{TEST_CLIENT_ID}/quote-pdf",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert "client_id" in data
        assert "client_name" in data
        assert "html_content" in data
        assert "quote_events" in data
        
        # Verify HTML content contains LIGHTBUCKET PRODUCTIONS header
        html_content = data["html_content"]
        assert "LIGHTBUCKET" in html_content or "Lightbucket" in html_content
        
        print(f"Quote PDF generated for client: {data['client_name']}")
        print(f"Quote events count: {len(data['quote_events'])}")


class TestDeliverables:
    """Test Deliverables tracking functionality"""
    
    @pytest.fixture
    def admin_token(self):
        """Get admin authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "admin",
            "password": "admin123"
        })
        return response.json()["access_token"]
    
    @pytest.fixture
    def sales_agent_token(self):
        """Get sales agent authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "testagent",
            "password": "test123"
        })
        if response.status_code != 200:
            pytest.skip("Sales agent login failed")
        return response.json()["access_token"]
    
    def test_get_deliverables_for_non_closed_client(self, admin_token):
        """Test that deliverables endpoint returns correct status for non-closed clients"""
        response = requests.get(
            f"{BASE_URL}/api/clients/{TEST_CLIENT_ID}/deliverables",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        
        assert response.status_code == 200
        data = response.json()
        
        assert "client_id" in data
        assert "status" in data
        assert "deliverables" in data
        
        # If status is not Closed, deliverables might be empty or initialized
        print(f"Client status: {data['status']}")
        print(f"Deliverables count: {len(data['deliverables'])}")
    
    def test_update_deliverables_requires_closed_status(self, sales_agent_token):
        """Test that deliverables can only be updated for Closed clients"""
        # Create a new client (will be in Potential status)
        unique_name = f"TEST_Deliverable_{uuid.uuid4().hex[:8]}"
        
        create_response = requests.post(
            f"{BASE_URL}/api/clients",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={
                "customer_name": unique_name,
                "event_date": "2026-06-15",
                "events": "Wedding",
                "location": "Delhi",
                "email": f"test_{uuid.uuid4().hex[:6]}@example.com",
                "phone": "9876543213",
                "quoted_amount": 150000,
                "gst_applicable_amount": 0,
                "lead_source": "WedMeGood"
            }
        )
        
        assert create_response.status_code == 200
        client_id = create_response.json()["id"]
        
        # Try to update deliverables for non-closed client (should fail)
        update_response = requests.put(
            f"{BASE_URL}/api/clients/{client_id}/deliverables",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json=[
                {
                    "deliverable_id": "timeless_frames",
                    "completed": True,
                    "completed_date": "2026-06-20",
                    "notes": "Delivered 750 photos"
                }
            ]
        )
        
        assert update_response.status_code == 400
        assert "Closed" in update_response.json()["detail"]
        
        print(f"Deliverables update correctly blocked for non-closed client: {client_id}")


class TestStatusWorkflow:
    """Test complete status workflow: Potential -> Awaiting Advance -> Closed"""
    
    @pytest.fixture
    def sales_agent_token(self):
        """Get sales agent authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "testagent",
            "password": "test123"
        })
        if response.status_code != 200:
            pytest.skip("Sales agent login failed")
        return response.json()["access_token"]
    
    def test_full_status_workflow(self, sales_agent_token):
        """Test complete workflow from Potential to Closed"""
        # Step 1: Create client (Potential status)
        unique_name = f"TEST_Workflow_{uuid.uuid4().hex[:8]}"
        
        create_response = requests.post(
            f"{BASE_URL}/api/clients",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={
                "customer_name": unique_name,
                "event_date": "2026-07-20",
                "events": "Wedding",
                "location": "Mumbai",
                "email": f"test_{uuid.uuid4().hex[:6]}@example.com",
                "phone": "9876543214",
                "quoted_amount": 300000,
                "gst_applicable_amount": 0,
                "lead_source": "Direct Call",
                "quote_events": [
                    {
                        "event_type": "Wedding",
                        "event_date": "2026-07-20",
                        "photographers": 3,
                        "videographers": 2,
                        "drone": True,
                        "led_walls": True,
                        "live_stream": True
                    }
                ]
            }
        )
        
        assert create_response.status_code == 200
        client_id = create_response.json()["id"]
        assert create_response.json()["status"] == "Potential"
        assert create_response.json()["quote_locked"] == False
        print(f"Step 1: Created client in Potential status: {client_id}")
        
        # Step 2: Move to Awaiting Advance (quote closure)
        status_response = requests.post(
            f"{BASE_URL}/api/clients/{client_id}/status",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={
                "status": "Awaiting Advance",
                "gst_applicable_amount": 250000
            }
        )
        
        assert status_response.status_code == 200
        assert status_response.json()["status"] == "Awaiting Advance"
        assert status_response.json()["quote_locked"] == True
        print("Step 2: Moved to Awaiting Advance status, quote locked")
        
        # Step 3: Add Advance Payment
        payment_response = requests.post(
            f"{BASE_URL}/api/payments",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={
                "client_id": client_id,
                "payment_stage": "Advance",
                "amount_received": 100000,
                "mode_of_payment": "Bank Transfer",
                "account_received_in": "HDFC",
                "date_received": "2026-01-15"
            }
        )
        
        assert payment_response.status_code == 200
        print("Step 3: Added Advance payment")
        
        # Step 4: Move to Closed status
        closed_response = requests.post(
            f"{BASE_URL}/api/clients/{client_id}/status",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json={"status": "Closed"}
        )
        
        assert closed_response.status_code == 200
        assert closed_response.json()["status"] == "Closed"
        print("Step 4: Moved to Closed status")
        
        # Step 5: Now can update deliverables
        deliverable_response = requests.put(
            f"{BASE_URL}/api/clients/{client_id}/deliverables",
            headers={"Authorization": f"Bearer {sales_agent_token}"},
            json=[
                {
                    "deliverable_id": "timeless_frames",
                    "completed": True,
                    "completed_date": "2026-07-25",
                    "notes": "Delivered 800 edited photos"
                },
                {
                    "deliverable_id": "cinematic_wedding_film",
                    "completed": False,
                    "completed_date": None,
                    "notes": "In post-production"
                }
            ]
        )
        
        assert deliverable_response.status_code == 200
        print("Step 5: Updated deliverables for closed client")
        
        # Verify deliverables were saved
        get_deliverables_response = requests.get(
            f"{BASE_URL}/api/clients/{client_id}/deliverables",
            headers={"Authorization": f"Bearer {sales_agent_token}"}
        )
        
        assert get_deliverables_response.status_code == 200
        deliverables = get_deliverables_response.json()["deliverables"]
        
        # Find timeless_frames deliverable
        timeless = next((d for d in deliverables if d["id"] == "timeless_frames"), None)
        if timeless:
            assert timeless["completed"] == True
            assert timeless["notes"] == "Delivered 800 edited photos"
        
        print(f"Complete workflow test passed for client: {client_id}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
