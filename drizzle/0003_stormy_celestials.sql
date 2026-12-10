ALTER TABLE "assessments" DROP CONSTRAINT "assessments_weight_positive";--> statement-breakpoint
CREATE INDEX "grades_student_id_idx" ON "grades" USING btree ("student_id");--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_weight_positive" CHECK ("assessments"."weight" > 0 and "assessments"."weight" <= 10);