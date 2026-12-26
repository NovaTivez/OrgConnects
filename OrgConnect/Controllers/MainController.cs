using OrgConnect.Models;
using OrgConnect.Models.Tables;
using System;
using System.Collections.Generic;
using OrgConnect.Models.Context;
using System.Diagnostics;
using System.Linq;
using System.Text.RegularExpressions;
using System.Web;
using System.Web.Mvc;
using System.Web.Helpers;
using System.Globalization;

namespace OrgConnect.Controllers
{
    public class MainController : Controller
    {
        [HttpGet]
        public JsonResult GetLayoutData()
        {
            Response.Cache.SetNoStore();
            try
            {
                using (var db = new OrgConnectContext())
                {
                    int userID = CurrentUserID();
                    bool loggedIn = userID != 0 && db.tbl_users.Any(x => x.userID == userID && x.isActive == 1);
                    bool isAdmin = loggedIn && IsAdmin(db);
                    string adminName = isAdmin ? db.tbl_members.Where(x => x.userID == userID)
                        .Select(x => x.firstName + " " + x.lastName).FirstOrDefault() : "";

                    var contact = db.tbl_organization_settings.OrderBy(x => x.settingID)
                        .Select(x => new
                        {
                            OfficeAddress = x.officeAddress,
                            ContactEmail = x.contactEmail,
                            ContactNumber = x.contactNumber
                        }).FirstOrDefault();

                    return Json(new
                    {
                        IsLoggedIn = loggedIn,
                        IsAdmin = isAdmin,
                        AdminName = adminName,
                        Contact = contact
                    }, JsonRequestBehavior.AllowGet);
                }
            }
            catch (Exception)
            {
                return Error("Could not load navigation details.", 500);
            }
        }

        public ActionResult LoginPage()
        {
            return View();
        }

        public ActionResult Index()
        {
            using (var db = new OrgConnectContext())
            {
                var page = db.tbl_content_pages.FirstOrDefault(x => x.pageKey == "home");
                ViewBag.WelcomeMessage = page == null ? "Connecting Members. Building Communities." : page.pageTitle;
                ViewBag.WelcomeContent = page == null ? "Join committees, read organization announcements and access your membership information in one place." : page.pageContent;
                ViewBag.Announcements = PublishedAnnouncements(db).Take(3).ToList();
            }
            return View();
        }

        private IQueryable<TblAnnouncementsModel> PublishedAnnouncements(OrgConnectContext db)
        {
            return from a in db.tbl_announcements
                   join st in db.tbl_announcement_status on a.announcementStatusID equals st.announcementStatusID
                   where st.statusName == "Published"
                   orderby a.publishedAt descending, a.announcementID descending
                   select a;
        }

        public ActionResult AnnouncementsPage()
        {
            using (var db = new OrgConnectContext())
            {
                return View(PublishedAnnouncements(db).ToList());
            }
        }

        public ActionResult RegistrationPage()
        {
            ViewBag.AdminMode = false;
            return View();
        }

        public ActionResult AboutPage()
        {
            using (var db = new OrgConnectContext())
            {
                ViewBag.Page = db.tbl_content_pages.FirstOrDefault(x => x.pageKey == "about");
            }
            return View();
        }

        public ActionResult ContactPage()
        {
            using (var db = new OrgConnectContext())
            {
                ViewBag.Settings = db.tbl_organization_settings.OrderBy(x => x.settingID).FirstOrDefault();
                ViewBag.Days = db.tbl_office_days.ToList();
            }
            return View();
        }

        public JsonResult GetRegistrationData(bool adminMode = false)
        {
            try
            {
                using (var db = new OrgConnectContext())
                {
                    var admin = adminMode && IsAdmin(db);
                    var allData = (from a in db.tbl_committee_positions
                                   join c in db.tbl_committees on a.committeeID equals c.committeeID
                                   join p in db.tbl_positions on a.positionID equals p.positionID
                                   where a.isActive == 1 && c.isActive == 1 && (admin || (a.hasAdminAccess == 0
                                       && c.committeeName != "Executive Committee"
                                       && p.positionName != "President" && p.positionName != "Vice President"
                                       && p.positionName != "Secretary" && p.positionName != "Treasurer"))
                                   orderby c.committeeID, p.positionID
                                   select new { Committee = c.committeeName, Position = p.positionName }).ToList();
                    return Json(allData, JsonRequestBehavior.AllowGet);
                }
            }
            catch (Exception)
            {
                return Error("Could not load registration choices.");
            }
        }

        private int CurrentUserID()
        {
            return Session["userID"] == null ? 0 : (int)Session["userID"];
        }

        private bool IsAdmin(OrgConnectContext db)
        {
            int userID = CurrentUserID();
            return (from u in db.tbl_users
                    join m in db.tbl_members on u.userID equals m.userID
                    join a in db.tbl_committee_positions on m.committeePositionID equals a.committeePositionID
                    join c in db.tbl_committees on a.committeeID equals c.committeeID
                    join p in db.tbl_positions on a.positionID equals p.positionID
                    join st in db.tbl_membership_status on m.membershipStatusID equals st.membershipStatusID
                    where u.userID == userID && u.isActive == 1 && st.statusName == "Active"
                        && a.isActive == 1 && a.hasAdminAccess == 1 && c.isActive == 1
                        && c.committeeName == "Executive Committee"
                        && (p.positionName == "President" || p.positionName == "Vice President"
                        || p.positionName == "Secretary" || p.positionName == "Treasurer")
                    select u.userID).Any();
        }

        private JsonResult Error(string message, int status = 400)
        {
            Response.StatusCode = status;
            Response.TrySkipIisCustomErrors = true;
            return Json(new { Message = message }, JsonRequestBehavior.AllowGet);
        }

        // Angular sends the form token in a request header.
        private bool ValidToken()
        {
            try
            {
                var cookie = Request.Cookies[AntiForgeryConfig.CookieName];
                AntiForgery.Validate(cookie == null ? null : cookie.Value, Request.Headers["RequestVerificationToken"]);
                return true;
            }
            catch { return false; }
        }

        private bool ValidText(string value, int max)
        {
            return !String.IsNullOrWhiteSpace(value) && value.Length <= max;
        }

        private bool ValidPassword(string password)
        {
            return password != null && Regex.IsMatch(password,
                @"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,32}$");
        }

        private bool ValidEmail(string email, int max)
        {
            return ValidText(email, max) && Regex.IsMatch(email, @"^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$");
        }

        [HttpPost]
        public JsonResult Login(string username, string password)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            using (var db = new OrgConnectContext())
            {
                if (!ValidText(username, 20) || !ValidText(password, 32)) return Error("Invalid username or password.");
                var user = db.tbl_users.Where(x => x.username == username && x.isActive == 1)
                    .Select(x => new { x.userID, x.passwordHash }).FirstOrDefault();
                bool verified = false;
                if (user != null)
                {
                    try { verified = Crypto.VerifyHashedPassword(user.passwordHash, password); }
                    catch { verified = false; }
                }
                if (!verified) return Error("Invalid username or password.", 401);
                Session.Clear();
                Session["userID"] = user.userID;
                return Json(new { Redirect = Url.Action(IsAdmin(db) ? "Dashboard" : "Profile", "Main") });
            }
        }

        [HttpPost]
        public JsonResult Logout()
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            Session.Clear();
            Session.Abandon();
            return Json(new { Redirect = Url.Action("LoginPage", "Main") });
        }

        public ActionResult Dashboard()
        {
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return RedirectToAction("LoginPage");
            }
            return View();
        }

        public ActionResult Members()
        {
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return RedirectToAction("LoginPage");
            }
            ViewBag.AdminMode = true;
            return View("RegistrationPage");
        }

        public ActionResult CMS(string tab = "pages")
        {
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return RedirectToAction("LoginPage");
            }
            ViewBag.CmsTab = new[] { "pages", "announcements", "committees", "settings", "logs" }.Contains(tab) ? tab : "pages";
            return View();
        }

        public new ActionResult Profile()
        {
            using (var db = new OrgConnectContext())
            {
                int id = CurrentUserID();
                if (!db.tbl_users.Any(x => x.userID == id && x.isActive == 1))
                    return RedirectToAction("LoginPage");
                var profile = GetMemberData(db, id).FirstOrDefault();
                if (profile == null) return RedirectToAction("LoginPage");
                return View(profile);
            }
        }

        private List<UserModel> GetMemberData(OrgConnectContext db, int userID = 0)
        {
            return (from m in db.tbl_members
                    join u in db.tbl_users on m.userID equals u.userID
                    join a in db.tbl_committee_positions on m.committeePositionID equals a.committeePositionID
                    join c in db.tbl_committees on a.committeeID equals c.committeeID
                    join p in db.tbl_positions on a.positionID equals p.positionID
                    join st in db.tbl_membership_status on m.membershipStatusID equals st.membershipStatusID
                    where userID == 0 || m.userID == userID
                    orderby m.memberID descending
                    select new UserModel
                    {
                        DatabaseID = m.memberID,
                        UserID = u.userID,
                        MemberID = m.memberCode,
                        FName = m.firstName,
                        MName = m.middleName,
                        LName = m.lastName,
                        Username = u.username,
                        Email = u.email,
                        ContactNumber = m.contactNumber,
                        Committee = c.committeeName,
                        Position = p.positionName,
                        MembershipStatusID = st.membershipStatusID,
                        Status = st.statusName,
                        IsActive = ((int?)u.isActive) ?? 0,
                        CreatedAt = m.createdAt
                    }).ToList();
        }

        public JsonResult GetMembers()
        {
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                return Json(GetMemberData(db), JsonRequestBehavior.AllowGet);
            }
        }

        private string CheckMember(OrgConnectContext db, UserModel m, bool editing)
        {
            if (m == null) return "Enter member information.";
            if (!ValidText(m.FName, 50) || m.FName.Trim().Length < 2 ||
                !ValidText(m.LName, 50) || m.LName.Trim().Length < 2 ||
                !Regex.IsMatch(m.FName, @"^[\p{L}\p{M} .'-]+$") || !Regex.IsMatch(m.LName, @"^[\p{L}\p{M} .'-]+$") ||
                (!String.IsNullOrEmpty(m.MName) && (m.MName.Length > 50 || !Regex.IsMatch(m.MName, @"^[\p{L}\p{M} .'-]+$"))))
                return "Enter valid names (2–50 characters for first and last name).";
            if (!Regex.IsMatch(m.MemberID ?? "", @"^ORG-\d{4}$")) return "Use member ID format ORG-0001.";
            if (!Regex.IsMatch(m.Username ?? "", @"^[A-Za-z0-9._-]{4,20}$")) return "Use a valid 4–20 character username.";
            if (!ValidEmail(m.Email, 50)) return "Enter a valid email (maximum 50 characters).";
            if (!Regex.IsMatch(m.ContactNumber ?? "", @"^09\d{9}$")) return "Enter an 11-digit mobile number.";
            if ((!editing || !String.IsNullOrEmpty(m.Password) || !String.IsNullOrEmpty(m.ConfirmPassword)) &&
                (!ValidPassword(m.Password) || m.Password != m.ConfirmPassword)) return "Password requirements or confirmation not met.";
            int userID = editing ? (db.tbl_members.Where(x => x.memberID == m.DatabaseID).Select(x => (int?)x.userID).FirstOrDefault() ?? 0) : 0;
            if (db.tbl_users.Any(x => x.userID != userID && (x.username == m.Username || x.email == m.Email)))
                return "Username or email already exists.";
            if (db.tbl_members.Any(x => x.memberID != m.DatabaseID && (x.memberCode == m.MemberID || x.contactNumber == m.ContactNumber)))
                return "Member ID or contact number already exists.";
            return null;
        }

        private int FindAssignment(OrgConnectContext db, UserModel m, bool admin)
        {
            return (from a in db.tbl_committee_positions
                    join c in db.tbl_committees on a.committeeID equals c.committeeID
                    join p in db.tbl_positions on a.positionID equals p.positionID
                    where c.committeeName == m.Committee && p.positionName == m.Position
                        && a.isActive == 1 && c.isActive == 1
                        && (admin || (a.hasAdminAccess == 0 && c.committeeName != "Executive Committee"
                        && p.positionName != "President" && p.positionName != "Vice President"
                        && p.positionName != "Secretary" && p.positionName != "Treasurer"))
                    select (int?)a.committeePositionID).FirstOrDefault() ?? 0;
        }

        [HttpPost]
        public JsonResult CreateMember(UserModel umodel)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            try
            {
                using (var db = new OrgConnectContext())
                using (var transaction = db.Database.BeginTransaction())
                {
                    bool admin = umodel != null && umodel.AdminMode && IsAdmin(db);
                    if (umodel != null) umodel.DatabaseID = 0;
                    var message = CheckMember(db, umodel, false);
                    if (message != null) return Error(message);
                    int assignment = FindAssignment(db, umodel, admin);
                    int status = admin && umodel.MembershipStatusID > 0 ? umodel.MembershipStatusID :
                        db.tbl_membership_status.Where(x => x.statusName == "Active").Select(x => x.membershipStatusID).FirstOrDefault();
                    if (assignment == 0 || !db.tbl_membership_status.Any(x => x.membershipStatusID == status))
                        return Error("Select a valid committee, position and status.");
                    var userData = new TblUsersModel()
                    {
                        username = umodel.Username,
                        email = umodel.Email,
                        passwordHash = Crypto.HashPassword(umodel.Password),
                        isActive = admin ? (umodel.IsActive == 1 ? 1 : 0) : 1,
                        createdAt = DateTime.Now,
                        updatedAt = DateTime.Now
                    };
                    db.tbl_users.Add(userData);
                    db.SaveChanges();
                    var memberData = new TblMembersModel()
                    {
                        userID = userData.userID,
                        memberCode = umodel.MemberID,
                        firstName = umodel.FName,
                        middleName = umodel.MName,
                        lastName = umodel.LName,
                        contactNumber = umodel.ContactNumber,
                        committeePositionID = assignment,
                        membershipStatusID = status,
                        createdAt = DateTime.Now,
                        updatedAt = DateTime.Now
                    };
                    db.tbl_members.Add(memberData);
                    db.SaveChanges();
                    if (admin)
                    {
                        AddLog(db, "Created member " + memberData.memberCode);
                        db.SaveChanges();
                    }
                    transaction.Commit();
                    return admin ? Json(GetMemberData(db)) : Json(new { Success = true });
                }
            }
            catch (Exception) { return Error("Unable to register member. Check for duplicate information."); }
        }

        [HttpPost]
        public JsonResult UpdateMember(UserModel umodel)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    var message = CheckMember(db, umodel, true);
                    if (message != null) return Error(message);
                    var m = db.tbl_members.Find(umodel.DatabaseID);
                    if (m == null) return Error("Member not found.");
                    var u = db.tbl_users.Find(m.userID);
                    int assignment = FindAssignment(db, umodel, true);
                    var status = db.tbl_membership_status.Find(umodel.MembershipStatusID);
                    if (u == null || assignment == 0 || status == null) return Error("Invalid member or selection.");
                    if (m.userID == CurrentUserID() && (assignment != m.committeePositionID ||
                        status.statusName != "Active" || umodel.IsActive != 1))
                        return Error("You cannot remove your own administrative access.");
                    u.username = umodel.Username; u.email = umodel.Email; u.isActive = umodel.IsActive == 1 ? 1 : 0;
                    if (!String.IsNullOrEmpty(umodel.Password)) u.passwordHash = Crypto.HashPassword(umodel.Password);
                    u.updatedAt = DateTime.Now;
                    m.memberCode = umodel.MemberID; m.firstName = umodel.FName; m.middleName = umodel.MName;
                    m.lastName = umodel.LName; m.contactNumber = umodel.ContactNumber; m.committeePositionID = assignment;
                    m.membershipStatusID = status.membershipStatusID; m.updatedAt = DateTime.Now;
                    AddLog(db, "Updated member " + m.memberCode);
                    db.SaveChanges();
                    return Json(GetMemberData(db));
                }
            }
            catch (Exception) { return Error("Unable to update member."); }
        }

        [HttpPost]
        public JsonResult RemoveMember(int memberID)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    var m = db.tbl_members.Find(memberID);
                    if (m == null) return Error("Member not found.");
                    if (m.userID == CurrentUserID()) return Error("You cannot delete your own account.");

                    var u = db.tbl_users.Find(m.userID);
                    if (u == null) return Error("The linked user account was not found.");
                    int userID = u.userID;

                    // Keep existing published content, settings and audit records intact.
                    if (db.tbl_members.Any(x => x.userID == userID && x.memberID != memberID) ||
                        db.tbl_announcements.Any(x => x.createdBy == userID) ||
                        db.tbl_content_pages.Any(x => x.updatedBy == userID) ||
                        db.tbl_organization_settings.Any(x => x.updatedBy == userID) ||
                        db.tbl_activity_logs.Any(x => x.userID == userID))
                        return Error("This account is linked to existing records. Use Edit to make the member inactive and disable account access.");

                    using (var transaction = db.Database.BeginTransaction())
                    {
                        string code = m.memberCode;
                        db.tbl_members.Remove(m);
                        db.SaveChanges();
                        db.tbl_users.Remove(u);
                        AddLog(db, "Deleted member " + code);
                        db.SaveChanges();
                        var rows = GetMemberData(db);
                        transaction.Commit();
                        return Json(rows);
                    }
                }
            }
            catch (Exception ex)
            {
                Trace.TraceError(ex.ToString());
                return Error("Unable to delete the member. Check linked database records and try again.");
            }
        }

        private void AddLog(OrgConnectContext db, string action)
        {
            var now = DateTime.Now;
            db.tbl_activity_logs.Add(new TblActivityLogsModel()
            {
                userID = CurrentUserID(),
                actionDescription = action.Length > 50 ? action.Substring(0, 47) + "..." : action,
                createdAt = now,
                updatedAt = now
            });
        }

        public JsonResult GetMembershipStatuses()
        {
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                var statuses = db.tbl_membership_status
                    .Select(x => new { x.membershipStatusID, x.statusName }).ToList();
                return Json(statuses, JsonRequestBehavior.AllowGet);
            }
        }

        public JsonResult GetCMSData()
        {
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    var settings = db.tbl_organization_settings.OrderBy(x => x.settingID).FirstOrDefault();
                    return Json(new
                    {
                        Pages = db.tbl_content_pages.Where(x => x.pageKey == "home" || x.pageKey == "about")
                            .Select(x => new { x.pageKey, x.pageTitle, x.pageContent }).ToList(),
                        Announcements = (from a in db.tbl_announcements
                                         join st in db.tbl_announcement_status on a.announcementStatusID equals st.announcementStatusID into statusGroup
                                         from st in statusGroup.DefaultIfEmpty()
                                         join u in db.tbl_users on a.createdBy equals u.userID into userGroup
                                         from u in userGroup.DefaultIfEmpty()
                                         orderby a.announcementID descending
                                         select new
                                         {
                                             a.announcementID,
                                             a.title,
                                             a.message,
                                             a.announcementStatusID,
                                             statusName = st == null ? "Unknown" : st.statusName,
                                             Author = u == null ? "Unknown" : u.username,
                                             a.publishedAt
                                         }).ToList(),
                        AnnouncementStatuses = db.tbl_announcement_status.Select(x => new { x.announcementStatusID, x.statusName }).ToList(),
                        MembershipStatuses = db.tbl_membership_status.Select(x => new { x.membershipStatusID, x.statusName }).ToList(),
                        Committees = db.tbl_committees.Select(x => new { x.committeeID, x.committeeName, x.committeeDescription, x.isActive }).ToList(),
                        Positions = db.tbl_positions.Select(x => new { x.positionID, x.positionName, x.positionDescription }).ToList(),
                        Assignments = (from a in db.tbl_committee_positions
                                       join c in db.tbl_committees on a.committeeID equals c.committeeID
                                       join p in db.tbl_positions on a.positionID equals p.positionID
                                       select new
                                       {
                                           a.committeePositionID,
                                           a.committeeID,
                                           a.positionID,
                                           a.hasAdminAccess,
                                           a.isActive,
                                           c.committeeName,
                                           p.positionName
                                       }).ToList(),
                        Days = db.tbl_office_days.OrderBy(x => x.dayID).ToList(),
                        Settings = settings == null ? null : new
                        {
                            settings.settingID,
                            settings.organizationName,
                            settings.contactPerson,
                            settings.contactEmail,
                            settings.contactNumber,
                            settings.officeAddress,
                            settings.officeStartDay,
                            settings.officeEndDay,
                            StartTime = settings.officeStartTime.ToString(@"hh\:mm"),
                            EndTime = settings.officeEndTime.ToString(@"hh\:mm")
                        },
                        Logs = (from l in db.tbl_activity_logs
                                join u in db.tbl_users on l.userID equals u.userID into userGroup
                                from u in userGroup.DefaultIfEmpty()
                                orderby l.logID descending
                                select new { l.logID, username = u == null ? "Unknown" : u.username, l.actionDescription, l.createdAt }).Take(100).ToList()
                    }, JsonRequestBehavior.AllowGet);
                }
            }
            catch (Exception ex)
            {
                Trace.TraceError(ex.ToString());
                return Error("Unable to load CMS data. Check database records and date values.", 500);
            }
        }

        [HttpPost]
        public JsonResult SavePage(TblContentPagesModel page)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                if (page == null || (page.pageKey != "home" && page.pageKey != "about") ||
                    !ValidText(page.pageTitle, 50) || !ValidText(page.pageContent, 150))
                    return Error("Enter a title (50) and content (150).");
                var data = db.tbl_content_pages.FirstOrDefault(x => x.pageKey == page.pageKey);
                if (data == null)
                {
                    data = new TblContentPagesModel { pageKey = page.pageKey, createdAt = DateTime.Now };
                    db.tbl_content_pages.Add(data);
                }
                data.pageTitle = page.pageTitle; data.pageContent = page.pageContent;
                data.updatedBy = CurrentUserID(); data.updatedAt = DateTime.Now;
                AddLog(db, "Updated " + page.pageKey + " page");
                db.SaveChanges();
                return Json(new { Success = true });
            }
        }

        [HttpPost]
        public JsonResult SaveAnnouncement(TblAnnouncementsModel announcement)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                if (announcement == null || !ValidText(announcement.title, 50) || !ValidText(announcement.message, 255))
                    return Error("Enter a title (50) and message (255).");
                var status = db.tbl_announcement_status.Find(announcement.announcementStatusID);
                if (status == null || !new[] { "Draft", "Published", "Archived" }.Contains(status.statusName))
                    return Error("Select a valid announcement status.");
                var data = db.tbl_announcements.Find(announcement.announcementID);
                if (data == null)
                {
                    if (announcement.announcementID != 0) return Error("Announcement not found.");
                    data = new TblAnnouncementsModel { createdBy = CurrentUserID(), createdAt = DateTime.Now };
                    db.tbl_announcements.Add(data);
                }
                var previous = db.tbl_announcement_status.Find(data.announcementStatusID);
                if (status.statusName == "Published" && (previous == null || previous.statusName != "Published"))
                    data.publishedAt = DateTime.Now;
                data.title = announcement.title; data.message = announcement.message;
                data.announcementStatusID = status.announcementStatusID; data.updatedAt = DateTime.Now;
                AddLog(db, "Saved announcement: " + data.title);
                db.SaveChanges();
                return Json(new { Success = true });
            }
        }

        [HttpPost]
        public JsonResult SaveCommittee(TblCommitteesModel committee)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                if (committee == null || !ValidText(committee.committeeName, 50) || !ValidText(committee.committeeDescription, 100))
                    return Error("Enter committee name (50) and description (100).");
                if (db.tbl_committees.Any(x => x.committeeID != committee.committeeID && x.committeeName == committee.committeeName))
                    return Error("Committee already exists.");
                var data = db.tbl_committees.Find(committee.committeeID);
                if (data != null && data.committeeName == "Executive Committee" &&
                    (committee.committeeName != data.committeeName || committee.isActive != 1))
                    return Error("The Executive Committee must remain active.");
                if (data != null && data.isActive == 1 && committee.isActive != 1 &&
                    (from m in db.tbl_members
                     join a in db.tbl_committee_positions on m.committeePositionID equals a.committeePositionID
                     join st in db.tbl_membership_status on m.membershipStatusID equals st.membershipStatusID
                     where a.committeeID == data.committeeID && st.statusName == "Active"
                     select m.memberID).Any())
                    return Error("Reassign active members before deactivating this committee.");
                if (data == null)
                {
                    if (committee.committeeID != 0) return Error("Committee not found.");
                    data = new TblCommitteesModel { createdAt = DateTime.Now };
                    db.tbl_committees.Add(data);
                }
                data.committeeName = committee.committeeName; data.committeeDescription = committee.committeeDescription;
                data.isActive = committee.isActive == 1 ? 1 : 0; data.updatedAt = DateTime.Now;
                AddLog(db, "Saved committee: " + data.committeeName);
                db.SaveChanges();
                return Json(new { Success = true });
            }
        }

        [HttpPost]
        public JsonResult SavePosition(TblPositionsModel position)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                if (position == null || !ValidText(position.positionName, 50) || !ValidText(position.positionDescription, 150))
                    return Error("Enter position name (50) and description (150).");
                if (db.tbl_positions.Any(x => x.positionID != position.positionID && x.positionName == position.positionName))
                    return Error("Position already exists.");
                var data = db.tbl_positions.Find(position.positionID);
                if (data != null && new[] { "President", "Vice President", "Secretary", "Treasurer" }.Contains(data.positionName)
                    && data.positionName != position.positionName) return Error("Executive position names cannot be changed.");
                if (data == null)
                {
                    if (position.positionID != 0) return Error("Position not found.");
                    data = new TblPositionsModel { createdAt = DateTime.Now };
                    db.tbl_positions.Add(data);
                }
                data.positionName = position.positionName; data.positionDescription = position.positionDescription;
                data.updatedAt = DateTime.Now;
                AddLog(db, "Saved position: " + data.positionName);
                db.SaveChanges();
                return Json(new { Success = true });
            }
        }

        [HttpPost]
        public JsonResult SaveAssignment(TblCommitteePositionsModel assignment)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                if (assignment == null) return Error("Select committee and position.");
                var committee = db.tbl_committees.Find(assignment.committeeID);
                var position = db.tbl_positions.Find(assignment.positionID);
                if (committee == null || position == null || committee.isActive != 1) return Error("Invalid committee or position.");
                bool executive = committee.committeeName == "Executive Committee" &&
                    new[] { "President", "Vice President", "Secretary", "Treasurer" }.Contains(position.positionName);
                if (assignment.hasAdminAccess == 1 && !executive) return Error("Only executive positions can have admin access.");
                if (db.tbl_committee_positions.Any(x => x.committeePositionID != assignment.committeePositionID &&
                    x.committeeID == assignment.committeeID && x.positionID == assignment.positionID))
                    return Error("This assignment already exists.");
                var data = db.tbl_committee_positions.Find(assignment.committeePositionID);
                if (data != null)
                {
                    if (db.tbl_members.Any(x => x.committeePositionID == data.committeePositionID) &&
                        (data.committeeID != assignment.committeeID || data.positionID != assignment.positionID ||
                        data.hasAdminAccess != assignment.hasAdminAccess))
                        return Error("Reassign existing members before changing this combination or its access.");
                    int id = CurrentUserID();
                    if (assignment.isActive != 1 && db.tbl_members.Any(x => x.userID == id && x.committeePositionID == data.committeePositionID))
                        return Error("You cannot disable your own assignment.");
                    if (data.isActive == 1 && assignment.isActive != 1 &&
                        (from m in db.tbl_members
                         join st in db.tbl_membership_status on m.membershipStatusID equals st.membershipStatusID
                         where m.committeePositionID == data.committeePositionID && st.statusName == "Active"
                         select m.memberID).Any())
                        return Error("Reassign active members before deactivating this assignment.");
                }
                else
                {
                    if (assignment.committeePositionID != 0) return Error("Assignment not found.");
                    data = new TblCommitteePositionsModel { createdAt = DateTime.Now };
                    db.tbl_committee_positions.Add(data);
                }
                data.committeeID = assignment.committeeID; data.positionID = assignment.positionID;
                data.hasAdminAccess = executive && assignment.hasAdminAccess == 1 ? 1 : 0;
                data.isActive = assignment.isActive == 1 ? 1 : 0; data.updatedAt = DateTime.Now;
                AddLog(db, "Saved assignment: " + committee.committeeName + " / " + position.positionName);
                db.SaveChanges();
                return Json(new { Success = true });
            }
        }

        [HttpPost]
        public JsonResult RemoveCMSRecord(string type, int id)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    if (type == "announcement")
                    {
                        var data = db.tbl_announcements.Find(id);
                        if (data == null) return Error("Announcement not found.");
                        db.tbl_announcements.Remove(data);
                        AddLog(db, "Deleted announcement: " + data.title);
                    }
                    else if (type == "committee")
                    {
                        var data = db.tbl_committees.Find(id);
                        if (data == null) return Error("Committee not found.");
                        if (data.committeeName == "Executive Committee")
                            return Error("The Executive Committee cannot be deleted.");
                        if (db.tbl_committee_positions.Any(x => x.committeeID == id))
                            return Error("Remove linked assignments before deleting this committee.");
                        db.tbl_committees.Remove(data);
                        AddLog(db, "Deleted committee: " + data.committeeName);
                    }
                    else if (type == "position")
                    {
                        var data = db.tbl_positions.Find(id);
                        if (data == null) return Error("Position not found.");
                        if (new[] { "President", "Vice President", "Secretary", "Treasurer" }.Contains(data.positionName))
                            return Error("Executive positions cannot be deleted.");
                        if (db.tbl_committee_positions.Any(x => x.positionID == id))
                            return Error("Remove linked assignments before deleting this position.");
                        db.tbl_positions.Remove(data);
                        AddLog(db, "Deleted position: " + data.positionName);
                    }
                    else if (type == "assignment")
                    {
                        var data = db.tbl_committee_positions.Find(id);
                        if (data == null) return Error("Assignment not found.");
                        if (db.tbl_members.Any(x => x.committeePositionID == id))
                            return Error("Reassign linked members before deleting this assignment.");
                        db.tbl_committee_positions.Remove(data);
                        AddLog(db, "Deleted assignment: " + id);
                    }
                    else return Error("Invalid record type.");
                    db.SaveChanges();
                    return Json(new { Success = true });
                }
            }
            catch (Exception ex)
            {
                Trace.TraceError(ex.ToString());
                return Error("Could not delete the record.");
            }
        }

        [HttpPost]
        public JsonResult SaveSettings(TblOrganizationSettingsModel settings, string startTime, string endTime)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            using (var db = new OrgConnectContext())
            {
                if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                TimeSpan start, end;
                if (settings == null || !ValidText(settings.organizationName, 50) || !ValidText(settings.contactPerson, 100) ||
                    !ValidEmail(settings.contactEmail, 50) || !Regex.IsMatch(settings.contactNumber ?? "", @"^09\d{9}$") ||
                    !ValidText(settings.officeAddress, 100) ||
                    !db.tbl_office_days.Any(x => x.dayID == settings.officeStartDay) ||
                    !db.tbl_office_days.Any(x => x.dayID == settings.officeEndDay) ||
                    settings.officeStartDay > settings.officeEndDay ||
                    !TimeSpan.TryParseExact(startTime, @"hh\:mm", CultureInfo.InvariantCulture, out start) ||
                    !TimeSpan.TryParseExact(endTime, @"hh\:mm", CultureInfo.InvariantCulture, out end) || start >= end)
                    return Error("Check contact details, office days and hours.");
                var data = db.tbl_organization_settings.OrderBy(x => x.settingID).FirstOrDefault();
                if (data == null)
                {
                    data = new TblOrganizationSettingsModel { createdAt = DateTime.Now };
                    db.tbl_organization_settings.Add(data);
                }
                data.organizationName = settings.organizationName; data.contactPerson = settings.contactPerson;
                data.contactEmail = settings.contactEmail; data.contactNumber = settings.contactNumber;
                data.officeAddress = settings.officeAddress; data.officeStartDay = settings.officeStartDay;
                data.officeEndDay = settings.officeEndDay; data.officeStartTime = start; data.officeEndTime = end;
                data.updatedBy = CurrentUserID(); data.updatedAt = DateTime.Now;
                AddLog(db, "Updated organization settings");
                db.SaveChanges();
                return Json(new { Success = true });
            }
        }

        [HttpGet]
        public JsonResult GetCardData()
        {
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    var members = db.tbl_members.Select(x => x.membershipStatusID).ToList();
                    var statuses = db.tbl_membership_status.Select(x => new { x.membershipStatusID, x.statusName }).ToList();
                    var announcementStatuses = db.tbl_announcement_status.Select(x => new { x.announcementStatusID, x.statusName }).ToList();
                    var allAnnouncements = db.tbl_announcements.Select(x => x.announcementStatusID).ToList();
                    var activeStatusIDs = statuses.Where(x => x.statusName == "Active").Select(x => x.membershipStatusID).ToList();
                    var publishedIDs = announcementStatuses.Where(x => x.statusName == "Published").Select(x => x.announcementStatusID).ToList();
                    var draftIDs = announcementStatuses.Where(x => x.statusName == "Draft").Select(x => x.announcementStatusID).ToList();

                    var cardModel = new CardModels()
                    {
                        TotalMembers = members.Count,
                        ActiveMembers = members.Count(m => activeStatusIDs.Contains(m)),
                        TotalCommittees = db.tbl_committees.Count(),
                        TotalPositions = db.tbl_positions.Count(),
                        Published = allAnnouncements.Count(a => publishedIDs.Contains(a)),
                        Draft = allAnnouncements.Count(a => draftIDs.Contains(a))
                    };

                    return Json(cardModel, JsonRequestBehavior.AllowGet);
                }
            }
            catch (Exception ex)
            {
                Trace.TraceError(ex.ToString());
                return Error("Unable to load dashboard data. Check database records and date values.", 500);
            }
        }

        [HttpGet]
        public JsonResult DashboardBarData(int year = 0)
        {
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    if (year < 1900 || year > DateTime.Now.Year) year = DateTime.Now.Year;

                    var members = db.tbl_members.Select(x => new { x.committeePositionID, x.membershipStatusID, x.createdAt }).ToList();
                    var committees = db.tbl_committees.Select(x => new { x.committeeID, x.committeeName, x.isActive }).ToList();
                    var positions = db.tbl_positions.Select(x => new { x.positionID, x.positionName }).ToList();
                    var statuses = db.tbl_membership_status.Select(x => new { x.membershipStatusID, x.statusName }).ToList();
                    var assignments = db.tbl_committee_positions.Select(x => new { x.committeePositionID, x.committeeID, x.positionID, x.hasAdminAccess, x.isActive }).ToList();
                    var activeStatusIDs = statuses.Where(x => x.statusName == "Active").Select(x => x.membershipStatusID).ToList();
                    var committeeRows = (from c in committees
                                         let assignmentIDs = assignments.Where(a => a.committeeID == c.committeeID).Select(a => a.committeePositionID).ToList()
                                         select new
                                         {
                                             Name = c.committeeName,
                                             Total = members.Count(m => assignmentIDs.Contains(m.committeePositionID)),
                                             Active = members.Count(m => assignmentIDs.Contains(m.committeePositionID) && activeStatusIDs.Contains(m.membershipStatusID)),
                                             Status = c.isActive == 1 ? "Active" : "Inactive"
                                         }).ToList();

                    var committeeLabels = committeeRows.Select(x => x.Name).ToList();
                    var committeeTotals = committeeRows.Select(x => x.Total).ToList();
                    var committeeActive = committeeRows.Select(x => x.Active).ToList();
                    int activeMembers = members.Count(m => activeStatusIDs.Contains(m.membershipStatusID));
                    if (committeeTotals.Sum() < members.Count)
                    {
                        committeeLabels.Add("Unknown committee");
                        committeeTotals.Add(members.Count - committeeTotals.Sum());
                        committeeActive.Add(activeMembers - committeeActive.Sum());
                    }

                    var positionLabels = positions.Select(x => x.positionName).ToList();
                    var positionTotals = positions.Select(p => members.Count(m => assignments.Any(a =>
                        a.committeePositionID == m.committeePositionID && a.positionID == p.positionID))).ToList();
                    if (positionTotals.Sum() < members.Count)
                    {
                        positionLabels.Add("Unknown position");
                        positionTotals.Add(members.Count - positionTotals.Sum());
                    }

                    var committeeModel = new BarModel()
                    {
                        BarLabel = committeeLabels,
                        BarSeries = new List<string> { "Members", "Active members" },
                        BarData = new List<List<int>> { committeeTotals, committeeActive }
                    };

                    var monthModel = new BarModel()
                    {
                        BarLabel = Enumerable.Range(1, 12)
                            .Select(m => CultureInfo.InvariantCulture.DateTimeFormat.GetAbbreviatedMonthName(m)).ToList(),
                        BarSeries = new List<string> { "Registrations" },
                        BarData = new List<List<int>>
                        {
                            Enumerable.Range(1, 12).Select(m => members.Count(x =>
                                ((DateTime?)x.createdAt).HasValue &&
                                ((DateTime?)x.createdAt).Value.Year == year &&
                                ((DateTime?)x.createdAt).Value.Month == m)).ToList()
                        }
                    };

                    var positionModel = new BarModel()
                    {
                        BarLabel = positionLabels,
                        BarSeries = new List<string> { "Members" },
                        BarData = new List<List<int>> { positionTotals }
                    };

                    return Json(new
                    {
                        Committee = committeeModel,
                        Month = monthModel,
                        Position = positionModel
                    }, JsonRequestBehavior.AllowGet);
                }
            }
            catch (Exception ex)
            {
                Trace.TraceError(ex.ToString());
                return Error("Unable to load dashboard data. Check database records and date values.", 500);
            }
        }

        [HttpGet]
        public JsonResult DashboardDonutData()
        {
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    var members = db.tbl_members.Select(x => x.membershipStatusID).ToList();
                    var statuses = db.tbl_membership_status.Select(x => new { x.membershipStatusID, x.statusName }).ToList();
                    var announcementStatuses = db.tbl_announcement_status.Select(x => new { x.announcementStatusID, x.statusName }).ToList();
                    var allAnnouncements = db.tbl_announcements.Select(x => x.announcementStatusID).ToList();
                    var membershipLabels = statuses.Select(x => x.statusName).ToList();
                    var membershipTotals = statuses.Select(st => members.Count(m => m == st.membershipStatusID)).ToList();
                    if (membershipTotals.Sum() < members.Count)
                    {
                        membershipLabels.Add("Unknown status");
                        membershipTotals.Add(members.Count - membershipTotals.Sum());
                    }

                    var announcementLabels = announcementStatuses.Select(x => x.statusName).ToList();
                    var announcementTotals = announcementStatuses.Select(st => allAnnouncements.Count(a =>
                        a == st.announcementStatusID)).ToList();
                    if (announcementTotals.Sum() < allAnnouncements.Count)
                    {
                        announcementLabels.Add("Unknown status");
                        announcementTotals.Add(allAnnouncements.Count - announcementTotals.Sum());
                    }

                    var membershipModel = new DonutModel()
                    {
                        DonutLabels = membershipLabels,
                        DonutData = membershipTotals
                    };

                    var announcementModel = new DonutModel()
                    {
                        DonutLabels = announcementLabels,
                        DonutData = announcementTotals
                    };

                    return Json(new
                    {
                        Membership = membershipModel,
                        Announcement = announcementModel
                    }, JsonRequestBehavior.AllowGet);
                }
            }
            catch (Exception ex)
            {
                Trace.TraceError(ex.ToString());
                return Error("Unable to load dashboard data. Check database records and date values.", 500);
            }
        }

        [HttpPost]
        public JsonResult SaveDashboardChart(TblDashboardChartsModel chart)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    if (chart == null || chart.chartID < 0 ||
                        !ValidText(chart.chartTitle, 50) || !ValidText(chart.chartDescription, 100))
                        return Error("Enter a chart title (50) and description (100).");
                    if (!new[] { "bar", "line", "doughnut" }.Contains(chart.chartType))
                        return Error("Select a valid chart type.");
                    if (!new[] { "committee", "activeCommittee", "registration", "membership", "position", "announcement" }.Contains(chart.chartSource))
                        return Error("Select a valid data source.");

                    var data = db.tbl_dashboard_charts.Find(chart.chartID);
                    bool isNew = chart.chartID == 0;
                    if (isNew)
                    {
                        data = new TblDashboardChartsModel { createdAt = DateTime.Now };
                        db.tbl_dashboard_charts.Add(data);
                    }
                    else if (data == null)
                        return Error("Chart not found.", 404);

                    data.chartTitle = chart.chartTitle.Trim();
                    data.chartDescription = chart.chartDescription.Trim();
                    data.chartType = chart.chartType;
                    data.chartSource = chart.chartSource;
                    data.updatedAt = DateTime.Now;
                    AddLog(db, isNew ? "Added dashboard chart" : "Updated dashboard chart #" + data.chartID);
                    db.SaveChanges();

                    return Json(new
                    {
                        Success = true,
                        Chart = new { data.chartID, data.chartTitle, data.chartDescription, data.chartType, data.chartSource }
                    });
                }
            }
            catch (Exception ex)
            {
                Trace.TraceError(ex.ToString());
                return Error("Unable to save chart.", 500);
            }
        }

        [HttpPost]
        public JsonResult RemoveDashboardChart(int chartID)
        {
            if (!ValidToken()) return Error("Refresh the page and try again.");
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    var chart = db.tbl_dashboard_charts.Find(chartID);
                    if (chart == null) return Error("Chart not found.", 404);
                    db.tbl_dashboard_charts.Remove(chart);
                    AddLog(db, "Deleted dashboard chart #" + chartID);
                    db.SaveChanges();
                    return Json(new { Success = true });
                }
            }
            catch (Exception ex)
            {
                Trace.TraceError(ex.ToString());
                return Error("Unable to delete chart.", 500);
            }
        }

        [HttpGet]
        public JsonResult GetDashboardData(int year = 0)
        {
            try
            {
                using (var db = new OrgConnectContext())
                {
                    if (!IsAdmin(db)) return Error("Administrator access required.", 403);
                    if (year < 1900 || year > DateTime.Now.Year) year = DateTime.Now.Year;

                    var members = db.tbl_members.Select(x => new { x.committeePositionID, x.membershipStatusID, x.createdAt }).ToList();
                    var memberRows = GetMemberData(db);
                    var committees = db.tbl_committees.Select(x => new { x.committeeID, x.committeeName, x.isActive }).ToList();
                    var positions = db.tbl_positions.Select(x => new { x.positionID, x.positionName }).ToList();
                    var statuses = db.tbl_membership_status.Select(x => new { x.membershipStatusID, x.statusName }).ToList();
                    var assignments = db.tbl_committee_positions.Select(x => new { x.committeePositionID, x.committeeID, x.positionID, x.hasAdminAccess, x.isActive }).ToList();
                    var activeStatusIDs = statuses.Where(x => x.statusName == "Active").Select(x => x.membershipStatusID).ToList();
                    var committeeRows = (from c in committees
                                         let assignmentIDs = assignments.Where(a => a.committeeID == c.committeeID).Select(a => a.committeePositionID).ToList()
                                         select new
                                         {
                                             Name = c.committeeName,
                                             Total = members.Count(m => assignmentIDs.Contains(m.committeePositionID)),
                                             Active = members.Count(m => assignmentIDs.Contains(m.committeePositionID) && activeStatusIDs.Contains(m.membershipStatusID)),
                                             Status = c.isActive == 1 ? "Active" : "Inactive"
                                         }).ToList();

                    var positionRows = (from a in assignments
                                        join c in committees on a.committeeID equals c.committeeID
                                        join p in positions on a.positionID equals p.positionID
                                        select new
                                        {
                                            Position = p.positionName,
                                            Committee = c.committeeName,
                                            Total = members.Count(m => m.committeePositionID == a.committeePositionID),
                                            Admin = a.hasAdminAccess == 1 ? "Yes" : "No",
                                            Status = a.isActive == 1 ? "Active" : "Inactive"
                                        }).ToList();

                    var announcementRows = (from a in db.tbl_announcements
                                            join st in db.tbl_announcement_status on a.announcementStatusID equals st.announcementStatusID into statusGroup
                                            from st in statusGroup.DefaultIfEmpty()
                                            join u in db.tbl_users on a.createdBy equals u.userID into userGroup
                                            from u in userGroup.DefaultIfEmpty()
                                            orderby a.createdAt descending
                                            select new
                                            {
                                                a.title,
                                                statusName = st == null ? "Unknown" : st.statusName,
                                                Author = u == null ? "Unknown" : u.username,
                                                a.publishedAt,
                                                a.createdAt
                                            }).ToList();

                    var chartSettings = db.tbl_dashboard_charts.OrderBy(x => x.chartID)
                        .Select(x => new
                        {
                            x.chartID,
                            x.chartTitle,
                            x.chartDescription,
                            x.chartType,
                            x.chartSource
                        }).ToList();

                    return Json(new
                    {
                        ChartSettings = chartSettings,
                        RecentMembers = memberRows.OrderByDescending(m => m.CreatedAt).Select(m => new
                        { m.MemberID, m.FName, m.LName, m.Username, m.Committee, m.Position, m.Status, m.CreatedAt }).ToList(),
                        Committees = committeeRows,
                        Positions = positionRows,
                        Announcements = announcementRows,
                        Years = members.Select(m => (DateTime?)m.createdAt)
                            .Where(d => d.HasValue).Select(d => d.Value.Year)
                            .Where(y => y >= 1900 && y <= DateTime.Now.Year)
                            .Concat(new[] { DateTime.Now.Year }).Distinct().OrderByDescending(y => y).ToList(),
                        MissingMemberLinks = Math.Max(0, members.Count - memberRows.Count),
                        Year = year
                    }, JsonRequestBehavior.AllowGet);
                }
            }
            catch (Exception ex)
            {
                Trace.TraceError(ex.ToString());
                return Error("Unable to load dashboard data. Check database records and date values.", 500);
            }
        }
    }
}
