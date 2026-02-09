import { useState, useEffect } from "react";
import axios from "axios";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "./ui/card";
import { Textarea } from "./ui/textarea";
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
  Lock,
  Calendar,
  CheckCircle,
  AlertCircle,
  Loader2,
  ClipboardList,
  Camera,
  Video,
  Package,
  Users,
  MapPin,
  Check,
  Download,
  FileText,
  Save,
  MessageSquare,
} from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ProductionHandoff = ({ clientId, clientStatus, isAdmin, clientData }) => {
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [client, setClient] = useState(clientData || null);
  const [productionNotes, setProductionNotes] = useState("");
  const [notesSaved, setNotesSaved] = useState(false);

  useEffect(() => {
    if (clientData) {
      setClient(clientData);
      setProductionNotes(clientData.production_notes || "");
      setNotesSaved(!!clientData.production_notes);
      setLoading(false);
    } else {
      fetchClientData();
    }
  }, [clientId, clientData]);

  const fetchClientData = async () => {
    try {
      const res = await axios.get(`${API}/clients/${clientId}`);
      setClient(res.data);
      setProductionNotes(res.data.production_notes || "");
      setNotesSaved(!!res.data.production_notes);
    } catch (error) {
      console.error("Error fetching client data:", error);
      toast.error("Failed to load client data");
    } finally {
      setLoading(false);
    }
  };

  const saveProductionNotes = async () => {
    if (!productionNotes.trim()) {
      toast.error("Please enter production notes before saving");
      return;
    }
    
    setSavingNotes(true);
    try {
      await axios.put(`${API}/clients/${clientId}/production-notes`, {
        production_notes: productionNotes
      });
      setNotesSaved(true);
      toast.success("Production notes saved successfully");
    } catch (error) {
      console.error("Error saving production notes:", error);
      toast.error(error.response?.data?.detail || "Failed to save production notes");
    } finally {
      setSavingNotes(false);
    }
  };

  const downloadProductionPDF = async () => {
    // Check if notes are saved
    if (!productionNotes.trim()) {
      toast.error("Production notes are mandatory. Please add notes before downloading.");
      return;
    }
    
    if (!notesSaved) {
      toast.error("Please save your production notes first before downloading.");
      return;
    }
    
    setDownloading(true);
    try {
      const response = await axios.get(`${API}/clients/${clientId}/production-pdf`);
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
      
      toast.success("Production sheet opened for download");
    } catch (error) {
      console.error("Error generating production PDF:", error);
      toast.error(error.response?.data?.detail || "Failed to generate production sheet");
    } finally {
      setDownloading(false);
    }
  };

  // Show message for non-closed clients
  if (clientStatus !== "Closed") {
    return (
      <Card className="border-gray-100 bg-gradient-to-br from-gray-50 to-white" data-testid="production-handoff-locked">
        <CardContent className="p-8">
          <div className="flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-amber-50 flex items-center justify-center">
              <Lock className="w-8 h-8 text-amber-500" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-800 mb-2">Production Handoff Not Available</h3>
              <p className="text-gray-500 max-w-md">
                Production Handoff is only available for <strong className="text-amber-600">Closed</strong> clients.
                The client must receive an advance payment and be marked as Closed before the production team can access this view.
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-400 mt-4">
              <span className="px-3 py-1 bg-gray-100 rounded-full">Current Status:</span>
              <Badge variant="outline" className={
                clientStatus === "Potential" ? "bg-blue-50 text-blue-700 border-blue-200" :
                clientStatus === "Awaiting Advance" ? "bg-amber-50 text-amber-700 border-amber-200" :
                clientStatus === "Lost" ? "bg-red-50 text-red-700 border-red-200" :
                "bg-gray-50 text-gray-700 border-gray-200"
              }>
                {clientStatus}
              </Badge>
            </div>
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

  const quoteEvents = client?.quote_events || [];
  const selectedDeliverables = client?.selected_deliverables || [];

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

  // Check if any equipment is allocated across all events
  const hasAnyDrone = quoteEvents.some(e => e.drone);
  const hasAnyLedWalls = quoteEvents.some(e => e.led_walls);
  const hasAnyLiveStream = quoteEvents.some(e => e.live_stream);

  return (
    <div className="space-y-6" data-testid="production-handoff">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ClipboardList className="w-6 h-6 text-[#7C9082]" />
          <h2 className="text-xl font-semibold text-gray-800">Production Handoff</h2>
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
            <Lock className="w-3 h-3 mr-1" /> Finalized
          </Badge>
        </div>
        <Button 
          variant="default" 
          size="sm" 
          onClick={downloadProductionPDF}
          disabled={downloading}
          className="bg-[#7C9082] hover:bg-[#6B7F70]"
          data-testid="download-production-pdf-btn"
        >
          {downloading ? (
            <Loader2 className="w-4 h-4 animate-spin mr-2" />
          ) : (
            <Download className="w-4 h-4 mr-2" />
          )}
          Download Production Sheet
        </Button>
      </div>

      {/* Info Banner */}
      <div className="p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg border border-green-100">
        <div className="flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-green-800">
              Quote Finalized - Ready for Production
            </p>
            <p className="text-sm text-green-600 mt-1">
              This client has paid the advance and the quote is locked. The production team can use this as the final scope of work.
            </p>
          </div>
        </div>
      </div>

      {/* Production Notes - MANDATORY */}
      <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-amber-600" />
              Production Direction Notes
              <Badge variant="outline" className="bg-red-50 text-red-600 border-red-200 text-xs">
                Required
              </Badge>
            </CardTitle>
            {notesSaved && (
              <Badge variant="outline" className="bg-green-50 text-green-600 border-green-200">
                <Check className="w-3 h-3 mr-1" /> Saved
              </Badge>
            )}
          </div>
          <CardDescription className="text-amber-700">
            Add notes for the production team including creative direction, special instructions, and any details from client calls.
            <strong className="block mt-1">This is mandatory before downloading the Production Sheet.</strong>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            placeholder="Enter production notes here...&#10;&#10;Examples:&#10;- Creative Director called on [date] - Client wants cinematic style&#10;- Focus on candid moments during ceremonies&#10;- Client requested specific songs for highlight reel&#10;- Special attention to bride's entry and varmala&#10;- Contact person on-site: [Name, Phone]"
            value={productionNotes}
            onChange={(e) => {
              setProductionNotes(e.target.value);
              setNotesSaved(false);
            }}
            rows={6}
            className="bg-white border-amber-200 focus:border-amber-400"
            data-testid="production-notes-textarea"
          />
          <div className="flex items-center justify-between mt-3">
            <p className="text-xs text-amber-600">
              {productionNotes.trim() ? `${productionNotes.length} characters` : "No notes added yet"}
            </p>
            <Button
              variant="default"
              size="sm"
              onClick={saveProductionNotes}
              disabled={savingNotes || !productionNotes.trim()}
              className="bg-amber-600 hover:bg-amber-700"
              data-testid="save-production-notes-btn"
            >
              {savingNotes ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Save Notes
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Client Summary Card */}
      <Card className="border-gray-100">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            Client Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-3 bg-gray-50 rounded-lg">
              <p className="text-xs uppercase text-gray-500 mb-1">Client</p>
              <p className="font-medium text-gray-800">{client?.customer_name || "-"}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded-lg">
              <p className="text-xs uppercase text-gray-500 mb-1">Primary Event Date</p>
              <p className="font-medium text-gray-800 flex items-center gap-1">
                <Calendar className="w-4 h-4 text-gray-400" />
                {client?.event_date || "-"}
              </p>
            </div>
            <div className="p-3 bg-gray-50 rounded-lg">
              <p className="text-xs uppercase text-gray-500 mb-1">Location</p>
              <p className="font-medium text-gray-800 flex items-center gap-1">
                <MapPin className="w-4 h-4 text-gray-400" />
                {client?.location || "-"}
              </p>
            </div>
            <div className="p-3 bg-gray-50 rounded-lg">
              <p className="text-xs uppercase text-gray-500 mb-1">Total Events</p>
              <p className="font-medium text-gray-800">{quoteEvents.length} events</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Events & Resource Allocation */}
      <Card className="border-gray-100">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            Events & Resource Allocation
          </CardTitle>
          <CardDescription>
            Finalized event schedule and crew allocation for this project.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {quoteEvents.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <AlertCircle className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="mb-2">No events were added to this quote.</p>
              <p className="text-sm text-gray-400">The sales team did not add any event details.</p>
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
                        {events[0]?.venue || client?.venue || client?.location || "-"}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* Event Type Row */}
                  <TableRow className="bg-green-50">
                    <TableCell className="font-semibold">Event</TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`event-${idx}`} className="text-center border-l">
                        <span className="font-medium text-green-700">{event.event_type}</span>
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
                      <TableCell key={`photo-${idx}`} className="text-center border-l">
                        {event.photographers > 0 ? (
                          <span className="flex items-center justify-center gap-1 font-medium">
                            <Check className="w-4 h-4 text-green-600" />
                            {event.photographers}
                          </span>
                        ) : (
                          <span className="text-gray-300">-</span>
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
                      <TableCell key={`video-${idx}`} className="text-center border-l">
                        {event.videographers > 0 ? (
                          <span className="flex items-center justify-center gap-1 font-medium">
                            <Check className="w-4 h-4 text-green-600" />
                            {event.videographers}
                          </span>
                        ) : (
                          <span className="text-gray-300">-</span>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* Drone Row */}
                  <TableRow>
                    <TableCell>Drone</TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`drone-${idx}`} className="text-center border-l">
                        {event.drone ? (
                          <Check className="w-4 h-4 text-green-600 mx-auto" />
                        ) : (
                          <span className="text-gray-300">-</span>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* LED Walls Row */}
                  <TableRow>
                    <TableCell>LED Walls</TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`led-${idx}`} className="text-center border-l">
                        {event.led_walls ? (
                          <Check className="w-4 h-4 text-green-600 mx-auto" />
                        ) : (
                          <span className="text-gray-300">-</span>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                  
                  {/* Live Stream Row */}
                  <TableRow>
                    <TableCell>Live Stream</TableCell>
                    {quoteEvents.map((event, idx) => (
                      <TableCell key={`live-${idx}`} className="text-center border-l">
                        {event.live_stream ? (
                          <Check className="w-4 h-4 text-green-600 mx-auto" />
                        ) : (
                          <span className="text-gray-300">-</span>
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
                      <TableCell key={`total-${idx}`} className="text-center border-l font-bold text-[#7C9082]">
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

      {/* Deliverables */}
      <Card className="border-gray-100">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Package className="w-5 h-5 text-purple-600" />
            Finalized Deliverables
            {selectedDeliverables.length > 0 && (
              <Badge variant="outline" className="bg-purple-50 text-purple-700 ml-2">
                {selectedDeliverables.length} items
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            Confirmed deliverables promised to the client. This is the final scope.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {selectedDeliverables.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Package className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p className="mb-2">No deliverables were selected for this quote.</p>
              <p className="text-sm text-gray-400">The sales team did not add any deliverables.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDeliverables.map((deliverable, index) => {
                const isCustom = deliverable.id?.startsWith('custom_');
                const hasFields = deliverable.fields && Object.keys(deliverable.fields).length > 0;
                
                return (
                  <div 
                    key={deliverable.id || index}
                    className={`p-4 rounded-lg border ${
                      isCustom 
                        ? "bg-amber-50 border-amber-200" 
                        : "bg-purple-50 border-purple-200"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 mt-0.5">
                        <Check className={`w-4 h-4 ${isCustom ? "text-amber-600" : "text-purple-600"}`} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`font-medium ${isCustom ? "text-amber-800" : "text-purple-800"}`}>
                            {deliverable.name}
                          </span>
                          {isCustom && (
                            <Badge variant="outline" className="bg-amber-100 text-amber-700 text-xs">
                              Custom
                            </Badge>
                          )}
                        </div>
                        {deliverable.description && (
                          <p className={`text-sm mt-1 ${isCustom ? "text-amber-600" : "text-purple-600"}`}>
                            {deliverable.description}
                          </p>
                        )}
                        {hasFields && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {Object.entries(deliverable.fields).map(([key, value]) => {
                              if (!value) return null;
                              // Format the key for display
                              const label = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                              return (
                                <Badge 
                                  key={key} 
                                  variant="outline" 
                                  className="bg-white text-purple-700 border-purple-300"
                                >
                                  {label}: {value}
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
            </div>
          )}
        </CardContent>
      </Card>

      {/* Equipment Summary */}
      {(hasAnyDrone || hasAnyLedWalls || hasAnyLiveStream) && (
        <Card className="border-gray-100">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-600" />
              Equipment Requirements
            </CardTitle>
            <CardDescription>
              Special equipment needed for this project.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              {hasAnyDrone && (
                <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 rounded-lg border border-blue-200">
                  <Check className="w-4 h-4 text-blue-600" />
                  <span className="font-medium text-blue-700">Drone Coverage</span>
                  <span className="text-sm text-blue-500">
                    ({quoteEvents.filter(e => e.drone).map(e => e.event_type).join(", ")})
                  </span>
                </div>
              )}
              {hasAnyLedWalls && (
                <div className="flex items-center gap-2 px-4 py-2 bg-purple-50 rounded-lg border border-purple-200">
                  <Check className="w-4 h-4 text-purple-600" />
                  <span className="font-medium text-purple-700">LED Walls</span>
                  <span className="text-sm text-purple-500">
                    ({quoteEvents.filter(e => e.led_walls).map(e => e.event_type).join(", ")})
                  </span>
                </div>
              )}
              {hasAnyLiveStream && (
                <div className="flex items-center gap-2 px-4 py-2 bg-green-50 rounded-lg border border-green-200">
                  <Check className="w-4 h-4 text-green-600" />
                  <span className="font-medium text-green-700">Live Streaming</span>
                  <span className="text-sm text-green-500">
                    ({quoteEvents.filter(e => e.live_stream).map(e => e.event_type).join(", ")})
                  </span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ProductionHandoff;
