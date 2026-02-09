import { useState, useEffect } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Checkbox } from "./ui/checkbox";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { toast } from "sonner";
import {
  CheckCircle,
  Circle,
  Camera,
  Film,
  BookOpen,
  Users,
  Cloud,
  Loader2,
  Save,
  Package,
} from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

// Icons for each deliverable
const deliverableIcons = {
  timeless_frames: Camera,
  cinematic_wedding_film: Film,
  full_feature_film: Film,
  albums: BookOpen,
  personalized_consultation: Users,
  secure_cloud_access: Cloud,
};

const DeliverableTracker = ({ clientId, clientStatus }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deliverables, setDeliverables] = useState([]);
  const [referenceDeliverables, setReferenceDeliverables] = useState([]);

  useEffect(() => {
    if (clientStatus === "Closed") {
      fetchDeliverables();
    } else {
      setLoading(false);
    }
  }, [clientId, clientStatus]);

  const fetchDeliverables = async () => {
    try {
      const [deliverablesRes, referenceRes] = await Promise.all([
        axios.get(`${API}/clients/${clientId}/deliverables`),
        axios.get(`${API}/reference/deliverables`),
      ]);
      
      setReferenceDeliverables(referenceRes.data.deliverables || []);
      
      // If client has deliverables, use them; otherwise use the reference list
      if (deliverablesRes.data.deliverables && deliverablesRes.data.deliverables.length > 0) {
        setDeliverables(deliverablesRes.data.deliverables);
      } else {
        // Initialize with reference list
        const initialDeliverables = referenceRes.data.deliverables.map(d => ({
          id: d.id,
          name: d.name,
          description: d.description,
          completed: false,
          completed_date: null,
          notes: null,
        }));
        setDeliverables(initialDeliverables);
      }
    } catch (error) {
      console.error("Error fetching deliverables:", error);
      toast.error("Failed to load deliverables");
    } finally {
      setLoading(false);
    }
  };

  const toggleDeliverable = (id, completed) => {
    setDeliverables(prev => prev.map(d => 
      d.id === id 
        ? { 
            ...d, 
            completed, 
            completed_date: completed ? new Date().toISOString().split("T")[0] : null 
          } 
        : d
    ));
  };

  const updateNote = (id, notes) => {
    setDeliverables(prev => prev.map(d => 
      d.id === id ? { ...d, notes } : d
    ));
  };

  const saveDeliverables = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/clients/${clientId}/deliverables`, 
        deliverables.map(d => ({
          deliverable_id: d.id,
          completed: d.completed,
          completed_date: d.completed_date,
          notes: d.notes,
        }))
      );
      toast.success("Deliverables saved successfully");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to save deliverables");
    } finally {
      setSaving(false);
    }
  };

  // Calculate completion stats
  const completedCount = deliverables.filter(d => d.completed).length;
  const totalCount = deliverables.length;
  const completionPercentage = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  if (clientStatus !== "Closed") {
    return (
      <Card className="border-gray-100 bg-gray-50">
        <CardContent className="p-6">
          <div className="flex items-center gap-3 text-gray-500">
            <Package className="w-5 h-5" />
            <p>Deliverables tracking is only available for <strong>Closed</strong> clients.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card className="border-gray-100">
        <CardContent className="p-6 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6" data-testid="deliverable-tracker">
      {/* Header */}
      <Card className="border-gray-100">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Package className="w-5 h-5 text-[#7C9082]" />
                Deliverables Tracker
              </CardTitle>
              <CardDescription>
                Track and manage deliverables for CRM integration
              </CardDescription>
            </div>
            <div className="flex items-center gap-4">
              {/* Progress indicator */}
              <div className="text-right">
                <p className="text-2xl font-bold text-[#7C9082]">{completionPercentage}%</p>
                <p className="text-xs text-gray-500">{completedCount} of {totalCount} completed</p>
              </div>
            </div>
          </div>
          
          {/* Progress bar */}
          <div className="w-full bg-gray-200 rounded-full h-2 mt-4">
            <div 
              className="bg-[#7C9082] h-2 rounded-full transition-all duration-300"
              style={{ width: `${completionPercentage}%` }}
            />
          </div>
        </CardHeader>

        <CardContent>
          <div className="space-y-4">
            {deliverables.map((deliverable) => {
              const Icon = deliverableIcons[deliverable.id] || Package;
              return (
                <div 
                  key={deliverable.id}
                  className={`p-4 rounded-lg border transition-colors ${
                    deliverable.completed 
                      ? "bg-green-50 border-green-200" 
                      : "bg-white border-gray-200 hover:border-gray-300"
                  }`}
                  data-testid={`deliverable-${deliverable.id}`}
                >
                  <div className="flex items-start gap-4">
                    <div className="flex items-center gap-3 flex-1">
                      <Checkbox
                        id={deliverable.id}
                        checked={deliverable.completed}
                        onCheckedChange={(checked) => toggleDeliverable(deliverable.id, checked)}
                        className="mt-1"
                      />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <Icon className={`w-5 h-5 ${deliverable.completed ? "text-green-600" : "text-gray-400"}`} />
                          <Label 
                            htmlFor={deliverable.id} 
                            className={`font-medium cursor-pointer ${
                              deliverable.completed ? "text-green-700 line-through" : "text-gray-800"
                            }`}
                          >
                            {deliverable.name}
                          </Label>
                          {deliverable.completed && (
                            <Badge variant="outline" className="bg-green-100 text-green-700 border-green-300 text-xs">
                              <CheckCircle className="w-3 h-3 mr-1" />
                              Completed
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-gray-500 mt-1 ml-7">
                          {deliverable.description}
                        </p>
                        
                        {/* Notes input */}
                        <div className="mt-2 ml-7">
                          <Input
                            placeholder="Add notes (optional)"
                            value={deliverable.notes || ""}
                            onChange={(e) => updateNote(deliverable.id, e.target.value)}
                            className="text-sm h-8"
                          />
                        </div>
                        
                        {deliverable.completed && deliverable.completed_date && (
                          <p className="text-xs text-green-600 mt-1 ml-7">
                            Completed on: {deliverable.completed_date}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Save Button */}
          <div className="mt-6 flex justify-end">
            <Button 
              onClick={saveDeliverables} 
              disabled={saving}
              className="bg-[#7C9082] hover:bg-[#6B7F70]"
              data-testid="save-deliverables-btn"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
              Save Deliverables
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default DeliverableTracker;
