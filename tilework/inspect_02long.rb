out = File.open("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/inspect_02long.txt", 'w')
begin
  m = Sketchup.active_model
  out.puts "model #{m.path}"
  r = lambda{|v| v.to_m.round(3)}
  def dump(e, out, r, ind)
    t = e.transformation
    b = e.bounds
    dname = e.respond_to?(:definition) ? e.definition.name : ''
    out.puts "#{ind}#{e.class.name.split('::').last} name='#{e.name}' def='#{dname}' hidden=#{e.hidden?} min=#{b.min.to_a.map(&r)} max=#{b.max.to_a.map(&r)} origin=#{t.origin.to_a.map(&r)} mat=#{e.material ? e.material.name : '-'}"
    ents = e.respond_to?(:definition) ? e.definition.entities : e.entities
    out.puts "#{ind}    faces=#{ents.grep(Sketchup::Face).size} mats=#{ents.grep(Sketchup::Face).map{|f| f.material ? f.material.name : '-'}.uniq.inspect}"
    ents.select{|x| x.is_a?(Sketchup::Group) || x.is_a?(Sketchup::ComponentInstance)}.each{|s| dump(s, out, r, ind + '      ')}
  end
  m.entities.select{|x| x.is_a?(Sketchup::Group) || x.is_a?(Sketchup::ComponentInstance)}.each{|e| dump(e, out, r, '')}
  out.puts "loose faces: #{m.entities.grep(Sketchup::Face).size}"
  out.puts "definitions: " + m.definitions.reject{|d| d.image?}.map{|d| "#{d.name}(#{d.instances.size})"}.join(', ')
  out.puts "materials: " + m.materials.map{|x| "#{x.name}#{x.texture ? '(tex '+x.texture.filename.to_s+' '+x.texture.image_width.to_s+'x'+x.texture.image_height.to_s+')' : ''}"}.join(', ')
rescue => ex
  out.puts "ERR #{ex} #{ex.backtrace.first(3)}"
ensure
  out.close
end
Sketchup.quit
