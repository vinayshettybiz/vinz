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
  Calendar,
  Camera,
  Video,
  Loader2,
  Save,
  Download,
  FileText,
  Check,
  Users,
  Package,
  PlusCircle,
} from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const QuoteBuilder = ({ clientId, clientData, isLocked, onUpdate }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [eventTypes, setEventTypes] = useState([]);
  const [deliverablesList, setDeliverablesList] = useState([]);
  
  // Quote events state
  const [quoteEvents, setQuoteEvents] = useState([]);
  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [newEvent, setNewEvent] = useState({
    event_type: "",
    event_date: "",
    venue: "",
    photographers: 0,
    videographers: 0,
    drone: false,
    led_walls: false,
    live_stream: false,
  });
  
  // Deliverables selection state
  const [selectedDeliverables, setSelectedDeliverables] = useState({});
  
  // Custom deliverables state
  const [customDeliverables, setCustomDeliverables] = useState([]);
  const [newCustomDeliverable, setNewCustomDeliverable] = useState("");

  useEffect(() => {
    fetchReferenceData();
    if (clientData?.quote_events) {
      setQuoteEvents(clientData.quote_events);
    }
    if (clientData?.selected_deliverables) {
      const deliverablesMap = {};
      clientData.selected_deliverables.forEach(d => {
        if (d.id.startsWith('custom_')) {
          // It's a custom deliverable
        } else {
          deliverablesMap[d.id] = { 
            selected: true, 
            fields: d.fields || {}
          };
        }
      });
      setSelectedDeliverables(deliverablesMap);
      
      // Load custom deliverables
      const customs = clientData.selected_deliverables
        .filter(d => d.id.startsWith('custom_'))
        .map(d => ({ id: d.id, text: d.name }));
      setCustomDeliverables(customs);
    }
    setLoading(false);
  }, [clientData]);

  const fetchReferenceData = async () => {
    try {
      const [eventTypesRes, deliverablesRes] = await Promise.all([
        axios.get(`${API}/reference/quote-event-types`),
        axios.get(`${API}/reference/deliverables`),
      ]);
      setEventTypes(eventTypesRes.data.event_types || []);
      setDeliverablesList(deliverablesRes.data.deliverables || []);
    } catch (error) {
      console.error("Error fetching reference data:", error);
    }
  };

  const addEvent = () => {
    if (!newEvent.event_type || !newEvent.event_date) {
      toast.error("Please select event type and date");
      return;
    }
    
    const event = {
      ...newEvent,
      id: `temp_${Date.now()}`,
      venue: newEvent.venue || clientData?.venue || clientData?.location || "",
    };
    
    setQuoteEvents([...quoteEvents, event]);
    setNewEvent({
      event_type: "",
      event_date: "",
      venue: "",
      photographers: 0,
      videographers: 0,
      drone: false,
      led_walls: false,
      live_stream: false,
    });
    setIsAddEventOpen(false);
    toast.success("Event added to quote");
  };

  const removeEvent = (index) => {
    const updated = quoteEvents.filter((_, i) => i !== index);
    setQuoteEvents(updated);
    toast.success("Event removed from quote");
  };

  const updateEventResource = (index, field, value) => {
    const updated = [...quoteEvents];
    updated[index] = { ...updated[index], [field]: value };
    setQuoteEvents(updated);
  };

  const toggleDeliverable = (id, checked) => {
    setSelectedDeliverables(prev => ({
      ...prev,
      [id]: { 
        selected: checked, 
        fields: prev[id]?.fields || {} 
      }
    }));
  };

  const updateDeliverableField = (deliverableId, fieldId, value) => {
    setSelectedDeliverables(prev => ({
      ...prev,
      [deliverableId]: {
        ...prev[deliverableId],
        fields: {
          ...(prev[deliverableId]?.fields || {}),
          [fieldId]: value
        }
      }
    }));
  };

  const addCustomDeliverable = () => {
    if (!newCustomDeliverable.trim()) {
      toast.error("Please enter a deliverable description");
      return;
    }
    const newCustom = {
      id: `custom_${Date.now()}`,
      text: newCustomDeliverable.trim()
    };
    setCustomDeliverables([...customDeliverables, newCustom]);
    setNewCustomDeliverable("");
    toast.success("Custom deliverable added");
  };

  const removeCustomDeliverable = (id) => {
    setCustomDeliverables(customDeliverables.filter(d => d.id !== id));
    toast.success("Custom deliverable removed");
  };

  const saveQuote = async () => {
    setSaving(true);
    try {
      // Convert selected deliverables to array format
      const deliverables = Object.entries(selectedDeliverables)
        .filter(([_, v]) => v.selected)
        .map(([id, data]) => {
          const deliverableInfo = deliverablesList.find(d => d.id === id);
          return {
            id,
            name: deliverableInfo?.name || id,
            description: deliverableInfo?.description || "",
            fields: data.fields || {}
          };
        });
      
      // Add custom deliverables
      customDeliverables.forEach(custom => {
        deliverables.push({
          id: custom.id,
          name: custom.text,
          description: "",
          fields: {}
        });
      });
      
      await axios.put(`${API}/clients/${clientId}`, {
        quote_events: quoteEvents,
        selected_deliverables: deliverables,
      });
      toast.success("Quote saved successfully");
      if (onUpdate) onUpdate();
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to save quote");
    } finally {
      setSaving(false);
    }
  };

  const downloadQuotePDF = async () => {
    try {
      const response = await axios.get(`${API}/clients/${clientId}/quote-pdf`);
      const { html_content } = response.data;
      
      const printWindow = window.open('', '_blank');
      printWindow.document.write(html_content);
      printWindow.document.close();
      printWindow.focus();
      
      const style = printWindow.document.createElement('style');
      style.textContent = `
        @media print {
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `;
      printWindow.document.head.appendChild(style);
      
      setTimeout(() => {
        printWindow.print();
      }, 500);
      
      toast.success("Quote PDF opened for download");
    } catch (error) {
      toast.error("Failed to generate quote PDF");
    }
  };

  // Group events by date for display
  const eventsByDate = quoteEvents.reduce((acc, event) => {
    const date = event.event_date || "TBD";
    if (!acc[date]) acc[date] = [];
    acc[date].push(event);
    return acc;
  }, {});

  const getTotalCrew = (event) => {
    return (event.photographers || 0) + (event.videographers || 0);
  };

  const selectedDeliverablesCount = Object.values(selectedDeliverables).filter(v => v.selected).length + customDeliverables.length;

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
    <div className="space-y-6" data-testid="quote-builder">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileText className="w-6 h-6 text-[#7C9082]" />
          <h2 className="text-xl font-semibold text-gray-800">Quote Builder</h2>
          {isLocked && (
            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
              Locked
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {(quoteEvents.length > 0 || selectedDeliverablesCount > 0) && (
            <Button 
              variant="outline" 
              size="sm" 
              onClick={downloadQuotePDF}
              data-testid="download-quote-btn"
            >
              <Download className="w-4 h-4 mr-1" /> Download Quote
            </Button>
          )}
          {!isLocked && (
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => setIsAddEventOpen(true)}
              data-testid="add-event-btn"
            >
              <Plus className="w-4 h-4 mr-1" /> Add Event
            </Button>
          )}
        </div>
      </div>

      {/* EVENTS & RESOURCE ALLOCATION FIRST */}
      <Card className="border-gray-100">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            Events & Resource Allocation
          </CardTitle>
          <CardDescription>
            Define events and allocate photographers, videographers, and equipment for each.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {quoteEvents.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Calendar className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="mb-2">No events added to the quote yet.</p>
              <p className="text-sm">Click "Add Event" to start building your quote.</p>
            </div>
          ) : (
            <div className="overflow-x-auto border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-800 text-white">
                    <TableHead className="text-white font-semibold w-48">LIGHTBUCKET PRODUCTIONS</TableHead>
                    {Object.entries(eventsByDate).map(([date, events]) => (
                      <TableHead 
                        key={date} 
                        colSpan={events.length}
                        className="text-center text-white font-semibold border-l border-gray-700"
                      >
                        {date}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {/* Venue Row */}
                  <TableRow className="bg-gray-100">
                    <TableCell className="font-semibold">Venue</TableCell>
                    {Object.entries(eventsByDate).map(([date, events]) => (
                      <TableCell 
                        key={`venue-${date}`} 
                        colSpan={events.length}
                        className="text-center border-l"
                      >
                        {events[0]?.venue || clientData?.venue || clientData?.location || "-"}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* Event Type Row */}
                  <TableRow className="bg-green-50">
                    <TableCell className="font-semibold">Event</TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`event-${idx}`} className="text-center border-l">
                        <div className="flex items-center justify-center gap-1">
                          <span className="font-medium">{event.event_type}</span>
                          {!isLocked && (
                            <button
                              onClick={() => removeEvent(idx)}
                              className="text-red-400 hover:text-red-600 ml-1"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* Photographers Row */}
                  <TableRow>
                    <TableCell className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-gray-500" />
                      Team of Photographers
                    </TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`photo-${idx}`} className="text-center border-l p-2">
                        {isLocked ? (
                          event.photographers > 0 ? (
                            <span className="flex items-center justify-center gap-1">
                              <Check className="w-4 h-4 text-green-600" />
                              ({event.photographers})
                            </span>
                          ) : "-"
                        ) : (
                          <Input
                            type="number"
                            min="0"
                            max="10"
                            value={event.photographers || 0}
                            onChange={(e) => updateEventResource(idx, "photographers", parseInt(e.target.value) || 0)}
                            className="w-16 h-8 text-center mx-auto"
                          />
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* Videographers Row */}
                  <TableRow>
                    <TableCell className="flex items-center gap-2">
                      <Video className="w-4 h-4 text-gray-500" />
                      Team of Videographers
                    </TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`video-${idx}`} className="text-center border-l p-2">
                        {isLocked ? (
                          event.videographers > 0 ? (
                            <span className="flex items-center justify-center gap-1">
                              <Check className="w-4 h-4 text-green-600" />
                              ({event.videographers})
                            </span>
                          ) : "-"
                        ) : (
                          <Input
                            type="number"
                            min="0"
                            max="10"
                            value={event.videographers || 0}
                            onChange={(e) => updateEventResource(idx, "videographers", parseInt(e.target.value) || 0)}
                            className="w-16 h-8 text-center mx-auto"
                          />
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* Drone Row */}
                  <TableRow>
                    <TableCell>Drone</TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`drone-${idx}`} className="text-center border-l">
                        {isLocked ? (
                          event.drone ? <Check className="w-4 h-4 text-green-600 mx-auto" /> : "-"
                        ) : (
                          <Checkbox
                            checked={event.drone}
                            onCheckedChange={(checked) => updateEventResource(idx, "drone", checked)}
                            className="mx-auto"
                          />
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* LED Walls Row */}
                  <TableRow>
                    <TableCell>LED Walls</TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`led-${idx}`} className="text-center border-l">
                        {isLocked ? (
                          event.led_walls ? <Check className="w-4 h-4 text-green-600 mx-auto" /> : "-"
                        ) : (
                          <Checkbox
                            checked={event.led_walls}
                            onCheckedChange={(checked) => updateEventResource(idx, "led_walls", checked)}
                            className="mx-auto"
                          />
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* Live Stream Row */}
                  <TableRow>
                    <TableCell>Live Stream</TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`live-${idx}`} className="text-center border-l">
                        {isLocked ? (
                          event.live_stream ? <Check className="w-4 h-4 text-green-600 mx-auto" /> : "-"
                        ) : (
                          <Checkbox
                            checked={event.live_stream}
                            onCheckedChange={(checked) => updateEventResource(idx, "live_stream", checked)}
                            className="mx-auto"
                          />
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* Total Crew Row */}
                  <TableRow className="bg-gray-100 font-semibold">
                    <TableCell className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-gray-600" />
                      Total Crew
                    </TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`total-${idx}`} className="text-center border-l font-bold">
                        {getTotalCrew(event)}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* DELIVERABLES SECOND */}
      <Card className="border-gray-100">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Package className="w-5 h-5 text-purple-600" />
            Deliverables
            {selectedDeliverablesCount > 0 && (
              <Badge variant="outline" className="bg-purple-50 text-purple-700 ml-2">
                {selectedDeliverablesCount} selected
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            Select deliverables and customize the details for this quote.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {deliverablesList.map((deliverable) => {
              const isSelected = selectedDeliverables[deliverable.id]?.selected || false;
              const fieldValues = selectedDeliverables[deliverable.id]?.fields || {};
              const hasFields = deliverable.fields && deliverable.fields.length > 0;
              
              return (
                <div 
                  key={deliverable.id}
                  className={`p-4 rounded-lg border transition-colors ${
                    isSelected 
                      ? "bg-purple-50 border-purple-200" 
                      : "bg-white border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id={`del-${deliverable.id}`}
                      checked={isSelected}
                      onCheckedChange={(checked) => toggleDeliverable(deliverable.id, checked)}
                      disabled={isLocked}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <Label 
                        htmlFor={`del-${deliverable.id}`} 
                        className={`font-medium cursor-pointer text-base ${
                          isSelected ? "text-purple-700" : "text-gray-800"
                        }`}
                      >
                        {deliverable.name}
                      </Label>
                      <p className="text-sm text-gray-500 mt-1">
                        {deliverable.description}
                      </p>
                      
                      {/* Dynamic Fields */}
                      {isSelected && hasFields && !isLocked && (
                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {deliverable.fields.map((field) => (
                            <div key={field.id} className="space-y-1">
                              <Label className="text-xs text-gray-600">{field.label}</Label>
                              <Input
                                type={field.type === "number" ? "number" : "text"}
                                placeholder={field.placeholder}
                                value={fieldValues[field.id] || ""}
                                onChange={(e) => updateDeliverableField(deliverable.id, field.id, e.target.value)}
                                className="h-9 text-sm"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                      
                      {/* Show field values when locked */}
                      {isSelected && hasFields && isLocked && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {deliverable.fields.map((field) => {
                            const value = fieldValues[field.id];
                            if (!value) return null;
                            return (
                              <Badge key={field.id} variant="outline" className="bg-purple-100 text-purple-700">
                                {field.label}: {value}
                              </Badge>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            
            {/* Custom Deliverables */}
            {customDeliverables.length > 0 && (
              <div className="border-t pt-4 mt-4">
                <h4 className="text-sm font-medium text-gray-700 mb-3">Custom Deliverables</h4>
                {customDeliverables.map((custom) => (
                  <div 
                    key={custom.id}
                    className="flex items-center justify-between p-3 bg-purple-50 border border-purple-200 rounded-lg mb-2"
                  >
                    <span className="text-purple-700">{custom.text}</span>
                    {!isLocked && (
                      <button
                        onClick={() => removeCustomDeliverable(custom.id)}
                        className="text-red-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            
            {/* Add Custom Deliverable */}
            {!isLocked && (
              <div className="border-t pt-4 mt-4">
                <Label className="text-sm font-medium text-gray-700 mb-2 block">
                  Add Custom Deliverable
                </Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="Enter custom deliverable (e.g., Pre-wedding photoshoot at Goa)"
                    value={newCustomDeliverable}
                    onChange={(e) => setNewCustomDeliverable(e.target.value)}
                    className="flex-1"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomDeliverable();
                      }
                    }}
                  />
                  <Button 
                    variant="outline" 
                    onClick={addCustomDeliverable}
                    className="shrink-0"
                  >
                    <PlusCircle className="w-4 h-4 mr-1" />
                    Add
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
      
      {/* Save Button */}
      {!isLocked && (
        <div className="flex justify-end">
          <Button 
            onClick={saveQuote} 
            disabled={saving} 
            className="bg-[#7C9082] hover:bg-[#6B7F70]"
            data-testid="save-quote-btn"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
            Save Quote
          </Button>
        </div>
      )}

      {/* Add Event Modal */}
      <Dialog open={isAddEventOpen} onOpenChange={setIsAddEventOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Event to Quote</DialogTitle>
            <DialogDescription>
              Select the event type, date, and initial resource allocation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Event Type *</Label>
              <Select
                value={newEvent.event_type}
                onValueChange={(v) => setNewEvent({ ...newEvent, event_type: v })}
              >
                <SelectTrigger data-testid="select-event-type">
                  <SelectValue placeholder="Select event type" />
                </SelectTrigger>
                <SelectContent>
                  {eventTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Event Date *</Label>
              <Input
                type="date"
                value={newEvent.event_date}
                onChange={(e) => setNewEvent({ ...newEvent, event_date: e.target.value })}
                data-testid="input-event-date"
              />
            </div>

            <div className="space-y-2">
              <Label>Venue (Optional)</Label>
              <Input
                placeholder={clientData?.venue || clientData?.location || "Enter venue"}
                value={newEvent.venue}
                onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Photographers</Label>
                <Input
                  type="number"
                  min="0"
                  value={newEvent.photographers}
                  onChange={(e) => setNewEvent({ ...newEvent, photographers: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-2">
                <Label>Videographers</Label>
                <Input
                  type="number"
                  min="0"
                  value={newEvent.videographers}
                  onChange={(e) => setNewEvent({ ...newEvent, videographers: parseInt(e.target.value) || 0 })}
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="drone"
                  checked={newEvent.drone}
                  onCheckedChange={(checked) => setNewEvent({ ...newEvent, drone: checked })}
                />
                <Label htmlFor="drone">Drone Coverage</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="led_walls"
                  checked={newEvent.led_walls}
                  onCheckedChange={(checked) => setNewEvent({ ...newEvent, led_walls: checked })}
                />
                <Label htmlFor="led_walls">LED Walls</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="live_stream"
                  checked={newEvent.live_stream}
                  onCheckedChange={(checked) => setNewEvent({ ...newEvent, live_stream: checked })}
                />
                <Label htmlFor="live_stream">Live Stream</Label>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-4 pt-4 border-t">
              <Button variant="outline" onClick={() => setIsAddEventOpen(false)}>
                Cancel
              </Button>
              <Button 
                onClick={addEvent} 
                className="bg-[#7C9082] hover:bg-[#6B7F70]"
                data-testid="confirm-add-event-btn"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Event
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default QuoteBuilder;
