import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import PasswordSetup from "./pages/PasswordSetup";
import Verify from "./pages/Verify";
import CompleteProfile from "./pages/CompleteProfile";
import NotFound from "./pages/NotFound";
import Forbidden from "./pages/Forbidden";
import StudentDashboard from "./pages/student/Dashboard";
import StudentProfile from "./pages/student/Profile";
import StudentCertificate from "./pages/student/Certificate";
import StudentPayment from "./pages/student/Payment";
import StudentAssignments from "./pages/student/Assignments";
import StudentProjects from "./pages/student/Projects";
import { StudentStageGate } from "./components/PaymentGate";
import MentorDashboard from "./pages/mentor/Dashboard";
import MentorAssignments from "./pages/mentor/Assignments";
import MentorStudents from "./pages/mentor/Students";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminStudents from "./pages/admin/Students";
import AdminMentors from "./pages/admin/Mentors";
import AdminUsers from "./pages/admin/Users";
import AdminPayment from "./pages/admin/Payment";

export default function App() {
  return (
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true
      }}
    >
      <AuthProvider>
        <div className="app-root">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/setup-password" element={<PasswordSetup />} />
          <Route path="/verify" element={<Verify />} />
          <Route
            path="/complete-profile"
            element={
              <ProtectedRoute roles={["student"]}>
                <CompleteProfile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student"
            element={
              <ProtectedRoute roles={["student"]}>
                <StudentStageGate />
              </ProtectedRoute>
            }
          >
            <Route element={<Layout />}>
              <Route index element={<StudentDashboard />} />
              <Route path="profile" element={<StudentProfile />} />
              <Route path="certificate" element={<StudentCertificate />} />
              <Route path="assignments" element={<StudentAssignments />} />
              <Route path="projects" element={<StudentProjects />} />
              <Route path="payment" element={<StudentPayment />} />
            </Route>
          </Route>
          <Route
            path="/mentor"
            element={
              <ProtectedRoute roles={["mentor", "admin"]}>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<MentorDashboard />} />
            <Route path="assignments" element={<MentorAssignments />} />
            <Route path="students" element={<MentorStudents />} />
          </Route>
          <Route
            path="/admin"
            element={
              <ProtectedRoute roles={["admin"]}>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="students" element={<AdminStudents />} />
            <Route path="mentors" element={<AdminMentors />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="payment" element={<AdminPayment />} />
          </Route>
          <Route path="/forbidden" element={<Forbidden />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}