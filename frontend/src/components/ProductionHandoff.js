import { useState, useEffect } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Checkbox } from "./ui/checkbox";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  Lock,
  Unlock,
  Calendar,
  CheckCircle,
  AlertCircle,
  Loader2,
  Save,
  ClipboardList,
} from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ProductionHandoff = ({ clientId, clientStatus, isAdmin }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [handoffData, setHandoffData] = useState(null);
  
  // Reference data
  const [servicesList, setServicesList] = useState([]);
  const [eventTypes, setEventTypes] = useState([]);
  const [eventServices, setEventServices] = useState([]);
  
  // Form state
  const [selectedServices, setSelectedServices] = useState({});
  const [events, setEvents] = useState([]);
  const [allocations, setAllocations] = useState({});
  
  // Modal state
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [newEvent, setNewEvent] = useState({ event_date: "", event_type: "", special_requirements: "" });

  useEffect(() => {
    fetchReferenceData();
    if (clientStatus === "Closed") {
      fetchHandoffData();
    } else {
      setLoading(false);
    }
  }, [clientId, clientStatus]);

  const fetchReferenceData = async () => {
    try {
      const [servicesRes, eventTypesRes, eventServicesRes] = await Promise.all([
        axios.get(`${API}/reference/services-offered`),
        axios.get(`${API}/reference/event-types`),
        axios.get(`${API}/reference/event-services`),
      ]);
      setServicesList(servicesRes.data.services);
      setEventTypes(eventTypesRes.data.event_types);
      setEventServices(eventServicesRes.data.services);
    } catch (error) {
      console.error("Error fetching reference data:", error);
    }
  };

  const fetchHandoffData = async () => {
    try {
      const res = await axios.get(`${API}/clients/${clientId}/production-handoff`);
      setHandoffData(res.data);
      
      // Populate selected services
      if (res.data.services_offered?.services) {
        const servicesMap = {};
        res.data.services_offered.services.forEach(s => {
          servicesMap[s.service_id] = {
            selected: true,
            subfield_value: s.subfield_value || ""
          };
        });
        setSelectedServices(servicesMap);
      }
      
      // Populate events
      setEvents(res.data.events || []);
      
      // Populate allocations
      if (res.data.allocations) {
        const allocMap = {};
        res.data.allocations.forEach(a => {
          const key = `${a.event_id}_${a.service_id}`;
          allocMap[key] = a.quantity;
        });
        setAllocations(allocMap);
      }
    } catch (error) {
      console.error("Error fetching handoff data:", error);
      toast.error("Failed to load production handoff data");
    } finally {
      setLoading(false);
    }
  };

  const handleServiceToggle = (serviceId, checked) => {
    setSelectedServices(prev => ({
      ...prev,
      [serviceId]: {
        selected: checked,
        subfield_value: checked ? (prev[serviceId]?.subfield_value || "") : ""
      }
    }));
  };

  const handleSubfieldChange = (serviceId, value) => {
    setSelectedServices(prev => ({
      ...prev,
      [serviceId]: {
        ...prev[serviceId],
        subfield_value: value
      }
    }));
  };

  const saveServices = async () => {
    const services = Object.entries(selectedServices)
      .filter(([_, v]) => v.selected)
      .map(([serviceId, data]) => ({
        service_id: serviceId,
        subfield_value: data.subfield_value || null
      }));
    
    if (services.length === 0) {
      toast.error("Please select at least one service");
      return;
    }
    
    // Validate subfields
    for (const service of services) {
      const serviceInfo = servicesList.find(s => s.id === service.service_id);
      if (serviceInfo?.has_subfield && !service.subfield_value) {
        toast.error(`Please fill the required field for ${serviceInfo.name}`);
        return;
      }
    }
    
    setSaving(true);
    try {
      await axios.post(`${API}/clients/${clientId}/services-offered`, {
        client_id: clientId,
        services
      });
      toast.success("Services saved successfully");
      fetchHandoffData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to save services");
    } finally {
      setSaving(false);
    }
  };

  const addEvent = async () => {
    if (!newEvent.event_date || !newEvent.event_type) {
      toast.error("Please fill event date and type");
      return;
    }
    
    setSaving(true);
    try {
      await axios.post(`${API}/clients/${clientId}/events`, {
        client_id: clientId,
        ...newEvent
      });
      toast.success("Event added successfully");
      setIsEventModalOpen(false);
      setNewEvent({ event_date: "", event_type: "", special_requirements: "" });
      fetchHandoffData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to add event");
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async (eventId) => {
    if (!confirm("Delete this event and its allocations?")) return;
    
    try {
      await axios.delete(`${API}/clients/${clientId}/events/${eventId}`);
      toast.success("Event deleted");
      fetchHandoffData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to delete event");
    }
  };

  const handleAllocationChange = (eventId, serviceId, quantity) => {
    const key = `${eventId}_${serviceId}`;
    setAllocations(prev => ({
      ...prev,
      [key]: quantity === "" ? "" : parseInt(quantity) || 0
    }));
  };

  const saveAllocations = async () => {
    // Build allocations array
    const allocationsList = [];
    Object.entries(allocations).forEach(([key, quantity]) => {
      if (quantity && quantity > 0) {
        const [eventId, serviceId] = key.split("_");
        allocationsList.push({
          client_id: clientId,
          event_id: eventId,
          service_id: serviceId,
          quantity: parseInt(quantity)
        });
      }
    });
    
    if (allocationsList.length === 0) {
      toast.error("Please allocate at least one service to an event");
      return;
    }
    
    setSaving(true);
    try {
      await axios.post(`${API}/clients/${clientId}/event-allocations`, allocationsList);
      toast.success("Allocations saved successfully");
      fetchHandoffData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to save allocations");
    } finally {
      setSaving(false);
    }
  };

  const lockHandoff = async () => {
    if (!confirm("Lock production handoff? Changes will require Admin approval after this.")) return;
    
    setSaving(true);
    try {
      await axios.post(`${API}/clients/${clientId}/production-handoff/lock`);
      toast.success("Production handoff locked successfully");
      fetchHandoffData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to lock");
    } finally {
      setSaving(false);
    }
  };

  const unlockHandoff = async () => {
    if (!confirm("Unlock production handoff? This action will be logged.")) return;
    
    setSaving(true);
    try {
      await axios.post(`${API}/clients/${clientId}/production-handoff/unlock`);
      toast.success("Production handoff unlocked");
      fetchHandoffData();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to unlock");
    } finally {
      setSaving(false);
    }
  };

  // Check which services are offered (for allocation validation)
  const offeredServiceIds = Object.entries(selectedServices)
    .filter(([_, v]) => v.selected)
    .map(([id]) => id);

  if (clientStatus !== "Closed") {
    return (
      <Card className="border-gray-100 bg-gray-50">
        <CardContent className="p-6">
          <div className="flex items-center gap-3 text-gray-500">
            <AlertCircle className="w-5 h-5" />
            <p>Production Handoff is only available for <strong>Closed</strong> clients.</p>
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

  const isLocked = handoffData?.is_locked;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ClipboardList className="w-6 h-6 text-[#7C9082]" />
          <h2 className="text-xl font-semibold text-gray-800">Production Handoff</h2>
          {isLocked && (
            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
              <Lock className="w-3 h-3 mr-1" /> Locked
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isLocked && isAdmin && (
            <Button variant="outline" size="sm" onClick={unlockHandoff} disabled={saving}>
              <Unlock className="w-4 h-4 mr-1" /> Unlock (Admin)
            </Button>
          )}
          {!isLocked && handoffData?.can_be_locked && (
            <Button variant="default" size="sm" onClick={lockHandoff} disabled={saving} className="bg-[#7C9082] hover:bg-[#6B7F70]">
              <Lock className="w-4 h-4 mr-1" /> Lock Handoff
            </Button>
          )}
        </div>
      </div>

      {/* Module 1: Services Offered */}
      <Card className="border-gray-100">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-green-600" />
            Services Offered (Master Scope)
          </CardTitle>
          <CardDescription>
            Select all services promised to the client. This becomes the contractual service scope.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {servicesList.map(service => (
              <div key={service.id} className="flex flex-col gap-2 p-3 rounded-lg border border-gray-100 hover:border-gray-200 transition-colors">
                <div className="flex items-center gap-3">
                  <Checkbox
                    id={service.id}
                    checked={selectedServices[service.id]?.selected || false}
                    onCheckedChange={(checked) => handleServiceToggle(service.id, checked)}
                    disabled={isLocked}
                  />
                  <Label htmlFor={service.id} className="font-medium cursor-pointer">
                    {service.name}
                  </Label>
                </div>
                
                {service.has_subfield && selectedServices[service.id]?.selected && (
                  <div className="ml-7">
                    {service.subfield_type === "select" ? (
                      <Select
                        value={selectedServices[service.id]?.subfield_value || ""}
                        onValueChange={(v) => handleSubfieldChange(service.id, v)}
                        disabled={isLocked}
                      >
                        <SelectTrigger className="w-full h-9">
                          <SelectValue placeholder={service.subfield_label} />
                        </SelectTrigger>
                        <SelectContent>
                          {service.subfield_options?.map(opt => (
                            <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        type={service.subfield_type === "number" ? "number" : "text"}
                        placeholder={service.subfield_label}
                        value={selectedServices[service.id]?.subfield_value || ""}
                        onChange={(e) => handleSubfieldChange(service.id, e.target.value)}
                        disabled={isLocked}
                        className="h-9"
                      />
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          
          {!isLocked && (
            <div className="mt-4 flex justify-end">
              <Button onClick={saveServices} disabled={saving} className="bg-[#7C9082] hover:bg-[#6B7F70]">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                Save Services
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Module 2: Events & Allocations */}
      <Card className="border-gray-100">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Calendar className="w-5 h-5 text-blue-600" />
                Events & Resource Allocation
              </CardTitle>
              <CardDescription>
                Define event dates and allocate resources for each event.
              </CardDescription>
            </div>
            {!isLocked && (
              <Button variant="outline" size="sm" onClick={() => setIsEventModalOpen(true)}>
                <Plus className="w-4 h-4 mr-1" /> Add Event
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Calendar className="w-10 h-10 mx-auto mb-2 text-gray-300" />
              <p>No events added yet. Click "Add Event" to create your first event.</p>
            </div>
          ) : (
            <>
              {/* Events List */}
              <div className="mb-6 space-y-3">
                {events.map(event => (
                  <div key={event.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center gap-4">
                      <Badge variant="outline" className="bg-blue-50 text-blue-700">
                        {event.event_type}
                      </Badge>
                      <span className="text-sm text-gray-600">{event.event_date}</span>
                      {event.special_requirements && (
                        <span className="text-xs text-gray-400 italic">"{event.special_requirements}"</span>
                      )}
                    </div>
                    {!isLocked && (
                      <Button variant="ghost" size="sm" onClick={() => deleteEvent(event.id)} className="text-red-500 hover:text-red-700">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              {/* Allocation Matrix */}
              {offeredServiceIds.length > 0 && events.length > 0 && (
                <div>
                  <h4 className="font-medium text-gray-700 mb-3">Service Allocation Matrix</h4>
                  <div className="overflow-x-auto border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-gray-50">
                          <TableHead className="font-semibold">Service</TableHead>
                          {events.map(event => (
                            <TableHead key={event.id} className="text-center min-w-[100px]">
                              <div className="text-xs">
                                <div className="font-medium">{event.event_type}</div>
                                <div className="text-gray-400">{event.event_date}</div>
                              </div>
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {eventServices
                          .filter(s => offeredServiceIds.includes(s.id))
                          .map(service => (
                            <TableRow key={service.id}>
                              <TableCell className="font-medium">{service.name}</TableCell>
                              {events.map(event => {
                                const key = `${event.id}_${service.id}`;
                                return (
                                  <TableCell key={event.id} className="text-center p-2">
                                    <Input
                                      type="number"
                                      min="0"
                                      placeholder="-"
                                      value={allocations[key] || ""}
                                      onChange={(e) => handleAllocationChange(event.id, service.id, e.target.value)}
                                      disabled={isLocked}
                                      className="w-16 h-8 text-center mx-auto"
                                    />
                                  </TableCell>
                                );
                              })}
                            </TableRow>
                          ))}
                      </TableBody>
                    </Table>
                  </div>
                  
                  {!isLocked && (
                    <div className="mt-4 flex justify-end">
                      <Button onClick={saveAllocations} disabled={saving} className="bg-[#7C9082] hover:bg-[#6B7F70]">
                        {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                        Save Allocations
                      </Button>
                    </div>
                  )}
                </div>
              )}
              
              {offeredServiceIds.length === 0 && (
                <div className="p-4 bg-amber-50 rounded-lg border border-amber-100">
                  <p className="text-sm text-amber-700">
                    <AlertCircle className="w-4 h-4 inline mr-1" />
                    Please save Services Offered first to enable allocation matrix.
                  </p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Add Event Modal */}
      <Dialog open={isEventModalOpen} onOpenChange={setIsEventModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Event</DialogTitle>
            <DialogDescription>Add a new event date for this client.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Event Date *</Label>
              <Input
                type="date"
                value={newEvent.event_date}
                onChange={(e) => setNewEvent({ ...newEvent, event_date: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Event Type *</Label>
              <Select value={newEvent.event_type} onValueChange={(v) => setNewEvent({ ...newEvent, event_type: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select event type" />
                </SelectTrigger>
                <SelectContent>
                  {eventTypes.map(type => (
                    <SelectItem key={type} value={type}>{type}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Special Requirements (Optional)</Label>
              <Textarea
                placeholder="e.g., Focus on rituals, Special bride entry coverage..."
                value={newEvent.special_requirements}
                onChange={(e) => setNewEvent({ ...newEvent, special_requirements: e.target.value })}
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="outline" onClick={() => setIsEventModalOpen(false)}>Cancel</Button>
              <Button onClick={addEvent} disabled={saving} className="bg-[#7C9082] hover:bg-[#6B7F70]">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                Add Event
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ProductionHandoff;
